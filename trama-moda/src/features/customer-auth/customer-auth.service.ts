import { randomUUID } from "node:crypto";
import { Op, QueryTypes, UniqueConstraintError } from "sequelize";
import { sequelize } from "../../database/db";
import { AppError } from "../../shared/errors/app-error";
import { comparePassword, generateOpaqueToken, hashPassword, sha256Hex } from "../../shared/auth/password";
import {
  keyedDigest,
  makeOtp,
  matchesDigest,
  normalizeEmail,
  otpDigest,
  otpExpirationMinutes,
} from "./customer-auth.security";
import { CustomerAccount } from "./customer-account.model";
import {
  ConfiguredCustomerEmailSender,
  CustomerEmailDeliveryError,
  validateCustomerEmailProviderConfiguration,
} from "./customer-email.service";
import type { CustomerEmailSender } from "./customer-email.service";
import { CustomerOtp } from "./customer-otp.model";
import { CustomerSession } from "./customer-session.model";

const SESSION_TTL_DAYS = 30;
const MAX_OTP_ATTEMPTS = 5;
const TERMS_VERSION = "initial";
const GENERIC_EMAIL_MESSAGE =
  "Solicitud recibida. Por seguridad, no confirmamos si se envió un código. Si no lo recibes, revisa spam o solicita otro más tarde.";

interface CustomerProfile {
  id: number;
  name: string;
  email: string;
  status: "pending" | "active" | "suspended";
  verifiedAt: Date | null;
}

interface CustomerAuthResult {
  sessionToken: string;
  profile: CustomerProfile;
  expiresAt: Date;
}

function sessionExpiry(): Date {
  return new Date(Date.now() + SESSION_TTL_DAYS * 24 * 60 * 60 * 1000);
}

function profileFor(account: CustomerAccount): CustomerProfile {
  return {
    id: account.id,
    name: account.full_name,
    email: account.email,
    status: account.status,
    verifiedAt: account.verified_at,
  };
}

function validatePassword(value: unknown): string {
  if (
    typeof value !== "string" ||
    value.length < 12 ||
    Buffer.byteLength(value, "utf8") > 72
  ) {
    throw new AppError(400, "La contraseña debe tener 12 caracteres y no superar 72 bytes.");
  }
  return value;
}

function validateName(value: unknown): string {
  if (typeof value !== "string") throw new AppError(400, "Ingresa tu nombre completo.");
  const name = value.trim();
  if (!name || name.length > 120) throw new AppError(400, "Ingresa un nombre válido.");
  return name;
}

function clientIp(ip: string | undefined): string {
  return ip && ip.length <= 100 ? ip : "unknown";
}

export class CustomerAuthService {
  constructor(
    private readonly mailer: CustomerEmailSender = new ConfiguredCustomerEmailSender(),
  ) {}

  async register(input: {
    name?: unknown;
    email?: unknown;
    password?: unknown;
    termsAccepted?: unknown;
    ip?: string;
  }): Promise<{ message: string }> {
    const name = validateName(input.name);
    const email = normalizeEmail(input.email);
    const password = validatePassword(input.password);
    if (input.termsAccepted !== true) throw new AppError(400, "Debes aceptar los términos y condiciones.");
    this.assertEmailConfigured();

    await this.consumeLimit("register-ip", clientIp(input.ip), 20, 3600);
    await this.consumeLimit("otp-email-minute", email, 1, 60);
    await this.consumeLimit("otp-email-hour", email, 5, 3600);

    let account: CustomerAccount | null = null;
    let otp: { code: string; expirationMinutes: number } | null = null;
    const transaction = await sequelize.transaction();
    try {
      account = await CustomerAccount.findOne({
        where: { email },
        transaction,
        lock: transaction.LOCK.UPDATE,
      });
      if (!account) {
        account = await CustomerAccount.create(
          {
            full_name: name,
            email,
            password_hash: await hashPassword(password),
            status: "pending",
            verified_at: null,
            terms_accepted_at: new Date(),
            terms_version: TERMS_VERSION,
          },
          { transaction },
        );
        otp = await this.issueOtp(account, transaction);
      } else if (account.status === "pending") {
        await account.update(
          { password_hash: await hashPassword(password) },
          { transaction },
        );
        otp = await this.issueOtp(account, transaction);
      }
      await transaction.commit();
    } catch (error) {
      await transaction.rollback();
      if (!(error instanceof UniqueConstraintError)) throw error;
      return { message: GENERIC_EMAIL_MESSAGE };
    }

    if (account && otp) await this.deliverOtp(account, otp);
    return { message: GENERIC_EMAIL_MESSAGE };
  }

  async verifyEmail(input: {
    email?: unknown;
    code?: unknown;
    ip?: string;
  }): Promise<{ message: string }> {
    const email = normalizeEmail(input.email);
    if (typeof input.code !== "string" || !/^\d{6}$/.test(input.code)) {
      throw new AppError(400, "Ingresa el código de seis dígitos.");
    }
    await this.consumeLimit("verify-ip", clientIp(input.ip), 30, 3600);
    await this.consumeLimit("verify-email", email, 10, 3600);

    const transaction = await sequelize.transaction();
    let transactionClosed = false;
    try {
      const account = await CustomerAccount.findOne({
        where: { email },
        transaction,
        lock: transaction.LOCK.UPDATE,
      });
      if (!account || account.status !== "pending") {
        await transaction.rollback();
        transactionClosed = true;
        throw new AppError(400, "El código no es válido o ha vencido.");
      }
      const otp = await CustomerOtp.findOne({
        where: {
          account_id: account.id,
          purpose: "verify_email",
          consumed_at: null,
          expires_at: { [Op.gt]: new Date() },
        },
        order: [["createdAt", "DESC"]],
        transaction,
        lock: transaction.LOCK.UPDATE,
      });
      if (!otp || otp.attempts >= MAX_OTP_ATTEMPTS) {
        await transaction.rollback();
        transactionClosed = true;
        throw new AppError(400, "El código no es válido o ha vencido.");
      }

      const expected = otpDigest(account.id, otp.purpose, input.code);
      if (!matchesDigest(otp.code_hash, expected)) {
        const attempts = otp.attempts + 1;
        await otp.update(
          { attempts, ...(attempts >= MAX_OTP_ATTEMPTS ? { consumed_at: new Date() } : {}) },
          { transaction },
        );
        await transaction.commit();
        transactionClosed = true;
        throw new AppError(400, "El código no es válido o ha vencido.");
      }

      const verifiedAt = new Date();
      await account.update({ status: "active", verified_at: verifiedAt }, { transaction });
      await CustomerOtp.update(
        { consumed_at: verifiedAt },
        { where: { account_id: account.id, purpose: "verify_email", consumed_at: null }, transaction },
      );
      await transaction.commit();
      transactionClosed = true;
      return { message: "Correo verificado. Ya puedes iniciar sesión." };
    } catch (error) {
      if (!transactionClosed) await transaction.rollback();
      throw error;
    }
  }

  async resendCode(input: { email?: unknown; ip?: string }): Promise<{ message: string }> {
    const email = normalizeEmail(input.email);
    this.assertEmailConfigured();
    await this.consumeLimit("resend-ip", clientIp(input.ip), 20, 3600);
    await this.consumeLimit("otp-email-minute", email, 1, 60);
    await this.consumeLimit("otp-email-hour", email, 5, 3600);

    let account: CustomerAccount | null = null;
    let otp: { code: string; expirationMinutes: number } | null = null;
    const transaction = await sequelize.transaction();
    try {
      account = await CustomerAccount.findOne({
        where: { email, status: "pending" },
        transaction,
        lock: transaction.LOCK.UPDATE,
      });
      if (account) otp = await this.issueOtp(account, transaction);
      await transaction.commit();
    } catch (error) {
      await transaction.rollback();
      throw error;
    }
    if (account && otp) await this.deliverOtp(account, otp);
    return { message: GENERIC_EMAIL_MESSAGE };
  }

  async login(input: { email?: unknown; password?: unknown; ip?: string }): Promise<CustomerAuthResult> {
    const email = normalizeEmail(input.email);
    const password = validatePasswordForLogin(input.password);
    await this.consumeLimit("login-ip", clientIp(input.ip), 20, 3600);
    await this.consumeLimit("login-email", email, 10, 3600);

    const account = await CustomerAccount.findOne({ where: { email } });
    const validPassword = account
      ? await comparePassword(password, account.password_hash)
      : await this.performDummyPasswordWork(password);
    if (!account || account.status !== "active" || !account.verified_at || !validPassword) {
      throw new AppError(401, "Credenciales no válidas o cuenta pendiente de verificación.");
    }

    const sessionToken = generateOpaqueToken();
    const expiresAt = sessionExpiry();
    await CustomerSession.create({
      account_id: account.id,
      token_hash: sha256Hex(sessionToken),
      family_id: randomUUID(),
      expires_at: expiresAt,
      status: "active",
    });
    return { sessionToken, profile: profileFor(account), expiresAt };
  }

  async profile(sessionToken: string | null): Promise<CustomerProfile> {
    if (!sessionToken || sessionToken.length > 512) throw new AppError(401, "Sesión no válida.");
    const session = await CustomerSession.findOne({
      where: {
        token_hash: sha256Hex(sessionToken),
        status: "active",
        expires_at: { [Op.gt]: new Date() },
      },
    });
    if (!session) throw new AppError(401, "Sesión no válida.");
    const account = await CustomerAccount.findOne({
      where: { id: session.account_id, status: "active", verified_at: { [Op.ne]: null } },
    });
    if (!account) throw new AppError(401, "Sesión no válida.");
    return profileFor(account);
  }

  async refresh(sessionToken: string | null): Promise<{ sessionToken: string; expiresAt: Date }> {
    if (!sessionToken || sessionToken.length > 512) throw new AppError(401, "Sesión no válida.");
    const transaction = await sequelize.transaction();
    let nextToken: string | null = null;
    let expiresAt: Date | null = null;
    let invalid = false;
    try {
      const session = await CustomerSession.findOne({
        where: { token_hash: sha256Hex(sessionToken) },
        transaction,
        lock: transaction.LOCK.UPDATE,
      });
      if (!session) {
        invalid = true;
      } else if (session.status !== "active" || session.expires_at.getTime() <= Date.now()) {
        await CustomerSession.update(
          { status: "inactive" },
          { where: { family_id: session.family_id }, transaction },
        );
        invalid = true;
      } else {
        const account = await CustomerAccount.findOne({
          where: { id: session.account_id, status: "active", verified_at: { [Op.ne]: null } },
          transaction,
          lock: transaction.LOCK.UPDATE,
        });
        if (!account) {
          await CustomerSession.update(
            { status: "inactive" },
            { where: { family_id: session.family_id }, transaction },
          );
          invalid = true;
        } else {
          nextToken = generateOpaqueToken();
          expiresAt = sessionExpiry();
          await session.update({ status: "inactive" }, { transaction });
          await CustomerSession.create(
            {
              account_id: account.id,
              token_hash: sha256Hex(nextToken),
              family_id: session.family_id,
              expires_at: expiresAt,
              status: "active",
            },
            { transaction },
          );
        }
      }
      await transaction.commit();
    } catch (error) {
      await transaction.rollback();
      throw error;
    }
    if (invalid || !nextToken || !expiresAt) throw new AppError(401, "Sesión no válida.");
    return { sessionToken: nextToken, expiresAt };
  }

  async logout(sessionToken: string | null): Promise<void> {
    if (!sessionToken || sessionToken.length > 512) return;
    await CustomerSession.update(
      { status: "inactive" },
      { where: { token_hash: sha256Hex(sessionToken), status: "active" } },
    );
  }

  private async issueOtp(
    account: CustomerAccount,
    transaction: import("sequelize").Transaction,
  ): Promise<{ code: string; expirationMinutes: number }> {
    const code = makeOtp();
    const expirationMinutes = otpExpirationMinutes();
    const createdAt = new Date();
    await CustomerOtp.update(
      { consumed_at: createdAt },
      {
        where: {
          account_id: account.id,
          purpose: "verify_email",
          consumed_at: null,
        },
        transaction,
      },
    );
    await CustomerOtp.create(
      {
        account_id: account.id,
        purpose: "verify_email",
        code_hash: otpDigest(account.id, "verify_email", code),
        attempts: 0,
        expires_at: new Date(createdAt.getTime() + expirationMinutes * 60_000),
        consumed_at: null,
      },
      { transaction },
    );
    return { code, expirationMinutes };
  }

  private async deliverOtp(
    account: CustomerAccount,
    otp: { code: string; expirationMinutes: number },
  ): Promise<void> {
    try {
      await this.mailer.sendVerification({
        recipient: account.email,
        name: account.full_name,
        code: otp.code,
        expirationMinutes: otp.expirationMinutes,
      });
      console.info("[customer-auth] verification email accepted", { accountId: account.id });
    } catch (error) {
      const details =
        typeof error === "object" && error !== null
          ? (error as { code?: unknown; statusCode?: unknown })
          : {};
      const networkCode =
        typeof details.code === "string" && /^[A-Za-z0-9_-]{1,48}$/.test(details.code)
          ? details.code
          : undefined;
      const providerStatus =
        error instanceof CustomerEmailDeliveryError
          ? error.providerStatus
          : typeof details.statusCode === "number" &&
              Number.isInteger(details.statusCode) &&
              details.statusCode >= 100 &&
              details.statusCode <= 599
            ? details.statusCode
            : undefined;
      const providerCode =
        error instanceof CustomerEmailDeliveryError
          ? error.providerCode
          : networkCode;
      console.error("[customer-auth] verification email delivery failed", {
        accountId: account.id,
        phase: "resend",
        errorType: error instanceof Error ? error.name : "UnknownError",
        ...(providerStatus ? { providerStatus } : {}),
        ...(providerCode ? { providerCode } : {}),
      });
    }
  }

  private async consumeLimit(
    scope: string,
    subject: string,
    maximum: number,
    windowSeconds: number,
  ): Promise<void> {
    await this.cleanupExpiredRateLimits();
    const bucketHash = keyedDigest(scope, subject);
    await sequelize.query(
      `INSERT INTO customer_auth_rate_limits
        (bucket_hash, hits, window_started_at, createdAt, updatedAt)
       VALUES (:bucketHash, 1, UTC_TIMESTAMP(), UTC_TIMESTAMP(), UTC_TIMESTAMP())
       ON DUPLICATE KEY UPDATE
         hits = IF(window_started_at <= DATE_SUB(UTC_TIMESTAMP(), INTERVAL ${windowSeconds} SECOND), 1, hits + 1),
         window_started_at = IF(window_started_at <= DATE_SUB(UTC_TIMESTAMP(), INTERVAL ${windowSeconds} SECOND), UTC_TIMESTAMP(), window_started_at),
         updatedAt = UTC_TIMESTAMP()`,
      { replacements: { bucketHash } },
    );
    const [row] = await sequelize.query<{ hits: number }>(
      "SELECT hits FROM customer_auth_rate_limits WHERE bucket_hash = :bucketHash",
      { replacements: { bucketHash }, type: QueryTypes.SELECT },
    );
    if (Number(row?.hits ?? 0) > maximum) {
      throw new AppError(429, "Demasiados intentos. Espera antes de volver a intentarlo.");
    }
  }

  private cleanupPending: Promise<unknown> | null = null;
  private lastRateLimitCleanup = 0;

  private async cleanupExpiredRateLimits(): Promise<void> {
    if (Date.now() - this.lastRateLimitCleanup < 10 * 60_000) return;
    if (!this.cleanupPending) {
      this.lastRateLimitCleanup = Date.now();
      this.cleanupPending = sequelize
        .query(
          "DELETE FROM customer_auth_rate_limits WHERE window_started_at < DATE_SUB(UTC_TIMESTAMP(), INTERVAL 1 DAY) LIMIT 500",
        )
        .catch((error: unknown) => {
          this.lastRateLimitCleanup = 0;
          throw error;
        })
        .finally(() => {
          this.cleanupPending = null;
        });
    }
    await this.cleanupPending;
  }

  private assertEmailConfigured(): void {
    validateCustomerEmailProviderConfiguration();
  }

  private async performDummyPasswordWork(password: string): Promise<boolean> {
    await hashPassword(password);
    return false;
  }
}

function validatePasswordForLogin(value: unknown): string {
  if (typeof value !== "string" || !value || Buffer.byteLength(value, "utf8") > 72) {
    throw new AppError(401, "Credenciales no válidas o cuenta pendiente de verificación.");
  }
  return value;
}
