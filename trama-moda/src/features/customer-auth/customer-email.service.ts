import nodemailer from "nodemailer";
import { Resend } from "resend";
import { AppError } from "../../shared/errors/app-error";

export interface VerificationEmail {
  recipient: string;
  name?: string;
  code: string;
  expirationMinutes: number;
}

export interface CustomerEmailSender {
  sendVerification(input: VerificationEmail): Promise<void>;
}

interface VerificationEmailPayload {
  from: string;
  to: string;
  subject: string;
  html: string;
  text: string;
}

interface ResendTransport {
  send(input: VerificationEmailPayload): Promise<unknown>;
}

export type CustomerEmailProviderName = "mailpit" | "resend";

export interface MailpitSmtpOptions {
  host: string;
  port: number;
  secure: boolean;
}

interface SmtpTransport {
  sendMail(input: VerificationEmailPayload): Promise<unknown>;
}

export type MailpitTransportFactory = (
  options: MailpitSmtpOptions,
) => SmtpTransport;

export type CustomerEmailProviderFactories = Record<
  CustomerEmailProviderName,
  () => CustomerEmailSender
>;

export class CustomerEmailConfigurationError extends AppError {
  constructor(message: string) {
    super(503, message);
    this.name = "CustomerEmailConfigurationError";
  }
}

export class CustomerEmailDeliveryError extends Error {
  constructor(
    readonly providerStatus?: number,
    readonly providerCode?: string,
  ) {
    super("Email delivery failed");
    this.name = "CustomerEmailDeliveryError";
  }
}

class ResendSdkTransport implements ResendTransport {
  private readonly client: Resend;

  constructor(apiKey: string) {
    this.client = new Resend(apiKey);
  }

  async send(input: VerificationEmailPayload): Promise<unknown> {
    return this.client.emails.send(input);
  }
}

function nodemailerTransportFactory(options: MailpitSmtpOptions): SmtpTransport {
  const transport = nodemailer.createTransport(options);
  return { sendMail: (input) => transport.sendMail(input) };
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => {
    const entities: Record<string, string> = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    };
    return entities[character];
  });
}

function verificationEmailPayload(
  from: string,
  input: VerificationEmail,
): VerificationEmailPayload {
  const customerName = input.name?.trim();
  const greeting = customerName ? `Hola, ${customerName}` : "Hola";
  const safeGreeting = escapeHtml(greeting);
  const subject = "Verifica tu correo | TramaModa";
  const text = `${greeting}\n\nGracias por crear tu cuenta. Introduce este código para verificar tu correo:\n\n${input.code}\n\nEl código vence en ${input.expirationMinutes} minutos. Si no solicitaste esta cuenta, puedes ignorar este mensaje.`;
  const html = `<!doctype html>
<html lang="es"><head><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;background:#f5f5f4;font-family:Arial,sans-serif;color:#1c1917">
  <main style="max-width:560px;margin:32px auto;padding:32px 24px;background:#fff">
    <p style="font-size:13px;letter-spacing:3px;font-weight:bold">TRAMAMODA</p>
    <h1 style="font-size:24px">${safeGreeting}</h1>
    <p>Gracias por crear tu cuenta. Introduce este código para verificar tu correo:</p>
    <p style="font-size:32px;letter-spacing:8px;font-weight:bold;text-align:center;padding:16px;background:#f5f5f4">${input.code}</p>
    <p>El código vence en ${input.expirationMinutes} minutos. Si no solicitaste esta cuenta, puedes ignorar este mensaje.</p>
  </main>
</body></html>`;

  return { from, to: input.recipient, subject, html, text };
}

function safeProviderDetails(error: unknown): { status?: number; code?: string } {
  if (typeof error !== "object" || error === null) return {};
  const details = error as {
    statusCode?: unknown;
    responseCode?: unknown;
    code?: unknown;
    name?: unknown;
  };
  const rawStatus =
    typeof details.statusCode === "number" ? details.statusCode : details.responseCode;
  const status =
    typeof rawStatus === "number" &&
    Number.isInteger(rawStatus) &&
    rawStatus >= 100 &&
    rawStatus <= 599
      ? rawStatus
      : undefined;
  const rawCode =
    typeof details.code === "string"
      ? details.code
      : typeof details.name === "string"
        ? details.name
        : undefined;
  const code =
    rawCode && /^[A-Za-z0-9_-]{1,48}$/.test(rawCode) ? rawCode : undefined;
  return { status, code };
}

function invalidConfiguration(message: string): CustomerEmailConfigurationError {
  return new CustomerEmailConfigurationError(message);
}

export function selectCustomerEmailProvider(
  environment: NodeJS.ProcessEnv = process.env,
): CustomerEmailProviderName {
  const configured = environment.CUSTOMER_EMAIL_PROVIDER?.trim().toLowerCase();
  const defaultProvider =
    environment.NODE_ENV === "production"
      ? "resend"
      : environment.NODE_ENV === "development"
        ? "mailpit"
        : undefined;
  const selected = configured || defaultProvider;

  if (selected !== "mailpit" && selected !== "resend") {
    throw invalidConfiguration(
      "Set CUSTOMER_EMAIL_PROVIDER to 'mailpit' or 'resend' for this environment.",
    );
  }
  if (environment.NODE_ENV === "production" && selected === "mailpit") {
    throw invalidConfiguration(
      "CUSTOMER_EMAIL_PROVIDER=mailpit is not allowed when NODE_ENV=production.",
    );
  }
  return selected;
}

function mailpitOptions(environment: NodeJS.ProcessEnv): MailpitSmtpOptions & { from: string } {
  const host = (environment.MAILPIT_HOST ?? "127.0.0.1").trim();
  const rawPort = environment.MAILPIT_PORT ?? "1025";
  const port = /^\d+$/.test(rawPort) ? Number(rawPort) : Number.NaN;
  const rawSecure = environment.MAILPIT_SECURE?.trim().toLowerCase();
  const secure =
    rawSecure === undefined || rawSecure === "false"
      ? false
      : rawSecure === "true"
        ? true
        : undefined;
  const from = environment.MAILPIT_FROM_EMAIL ?? "TramaModa <no-reply@tramamoda.local>";

  if (
    !["127.0.0.1", "localhost", "::1"].includes(host.toLowerCase()) ||
    !Number.isInteger(port) ||
    port < 1 ||
    port > 65535 ||
    secure === undefined ||
    !from.trim()
  ) {
    throw invalidConfiguration("Mailpit SMTP configuration is invalid.");
  }
  return { host, port, secure, from };
}

export function validateCustomerEmailProviderConfiguration(
  environment: NodeJS.ProcessEnv = process.env,
): CustomerEmailProviderName {
  const provider = selectCustomerEmailProvider(environment);
  if (provider === "resend") {
    if (!environment.RESEND_API_KEY || !environment.RESEND_FROM_EMAIL) {
      throw invalidConfiguration("RESEND_API_KEY and RESEND_FROM_EMAIL are required for Resend.");
    }
  } else {
    mailpitOptions(environment);
  }
  return provider;
}

function resendResultAccepted(result: unknown): boolean {
  if (typeof result !== "object" || result === null || Array.isArray(result)) return false;
  const response = result as { data?: unknown; error?: unknown };
  if (response.error !== null && response.error !== undefined) return false;
  if (typeof response.data !== "object" || response.data === null) return false;
  return (
    "id" in response.data &&
    typeof response.data.id === "string" &&
    response.data.id.trim().length > 0
  );
}

export class ResendEmailProvider implements CustomerEmailSender {
  constructor(
    private readonly transportFactory: (apiKey: string) => ResendTransport = (apiKey) =>
      new ResendSdkTransport(apiKey),
    private readonly environment: NodeJS.ProcessEnv = process.env,
  ) {}

  async sendVerification(input: VerificationEmail): Promise<void> {
    const apiKey = this.environment.RESEND_API_KEY;
    const from = this.environment.RESEND_FROM_EMAIL;
    if (!apiKey || !from) {
      throw invalidConfiguration("RESEND_API_KEY and RESEND_FROM_EMAIL are required for Resend.");
    }

    let result: unknown;
    try {
      result = await this.transportFactory(apiKey).send(
        verificationEmailPayload(from, input),
      );
    } catch (error) {
      const details = safeProviderDetails(error);
      throw new CustomerEmailDeliveryError(details.status, details.code);
    }
    if (!resendResultAccepted(result)) {
      const details =
        typeof result === "object" && result !== null && "error" in result
          ? safeProviderDetails(result.error)
          : {};
      throw new CustomerEmailDeliveryError(details.status, details.code);
    }
  }
}

function smtpResultAccepted(result: unknown, recipient: string): boolean {
  if (typeof result !== "object" || result === null || Array.isArray(result)) return false;
  const accepted = (result as { accepted?: unknown }).accepted;
  if (!Array.isArray(accepted)) return false;
  return accepted.some((address: unknown) => {
    const value =
      typeof address === "string"
        ? address
        : typeof address === "object" && address !== null && "address" in address
          ? address.address
          : undefined;
    return typeof value === "string" && value.toLowerCase() === recipient.toLowerCase();
  });
}

export class MailpitEmailProvider implements CustomerEmailSender {
  constructor(
    private readonly transportFactory: MailpitTransportFactory = nodemailerTransportFactory,
    private readonly environment: NodeJS.ProcessEnv = process.env,
  ) {}

  async sendVerification(input: VerificationEmail): Promise<void> {
    const configuration = mailpitOptions(this.environment);
    let result: unknown;
    try {
      const transport = this.transportFactory({
        host: configuration.host,
        port: configuration.port,
        secure: configuration.secure,
      });
      result = await transport.sendMail(
        verificationEmailPayload(configuration.from, input),
      );
    } catch (error) {
      const details = safeProviderDetails(error);
      throw new CustomerEmailDeliveryError(details.status, details.code);
    }
    if (!smtpResultAccepted(result, input.recipient)) {
      throw new CustomerEmailDeliveryError();
    }
  }
}

export class ConfiguredCustomerEmailSender implements CustomerEmailSender {
  private readonly providerFactories: CustomerEmailProviderFactories;

  constructor(
    private readonly environment: NodeJS.ProcessEnv = process.env,
    providerFactories?: CustomerEmailProviderFactories,
  ) {
    this.providerFactories = providerFactories ?? {
      mailpit: () => new MailpitEmailProvider(undefined, environment),
      resend: () => new ResendEmailProvider(undefined, environment),
    };
  }

  async sendVerification(input: VerificationEmail): Promise<void> {
    const provider = validateCustomerEmailProviderConfiguration(this.environment);
    await this.providerFactories[provider]().sendVerification(input);
  }
}
