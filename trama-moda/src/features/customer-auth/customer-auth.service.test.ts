import assert from "node:assert/strict";
import test from "node:test";
import { sequelize } from "../../database/db";
import { AppError } from "../../shared/errors/app-error";
import { comparePassword, hashPassword, sha256Hex } from "../../shared/auth/password";
import { CustomerAccount } from "./customer-account.model";
import { CustomerOtp } from "./customer-otp.model";
import { CustomerSession } from "./customer-session.model";
import { CustomerAuthService } from "./customer-auth.service";
import type { CustomerEmailSender } from "./customer-email.service";
import { otpDigest } from "./customer-auth.security";

interface DatabaseMockOptions {
  queryError?: Error;
  accountCreateError?: Error;
  existingAccount?: Record<string, unknown>;
}

function replaceMethod(target: object, key: string, value: unknown): () => void {
  const descriptor = Object.getOwnPropertyDescriptor(target, key);
  Object.defineProperty(target, key, { configurable: true, writable: true, value });
  return () => {
    if (descriptor) Object.defineProperty(target, key, descriptor);
    else Reflect.deleteProperty(target, key);
  };
}

function mockRegistrationDatabase(options: DatabaseMockOptions = {}) {
  let committed = false;
  let rolledBack = false;
  let storedOtp: Record<string, unknown> | undefined;
  let createdAccount: Record<string, unknown> | undefined;
  const restore: Array<() => void> = [];
  const transaction = {
    LOCK: { UPDATE: "UPDATE" },
    commit: async () => {
      committed = true;
    },
    rollback: async () => {
      rolledBack = true;
    },
  };

  restore.push(
    replaceMethod(sequelize, "transaction", async () => transaction),
    replaceMethod(sequelize, "query", async (sql: unknown) => {
      if (options.queryError) throw options.queryError;
      return typeof sql === "string" && sql.startsWith("SELECT hits") ? [{ hits: 1 }] : [];
    }),
    replaceMethod(
      CustomerAccount,
      "findOne",
      async () => options.existingAccount ?? null,
    ),
    replaceMethod(CustomerAccount, "create", async (values: Record<string, unknown>) => {
      if (options.accountCreateError) throw options.accountCreateError;
      createdAccount = {
        id: 41,
        full_name: "Cliente",
        email: "cliente@example.com",
        status: "pending",
        verified_at: null,
        ...values,
      };
      return createdAccount;
    }),
    replaceMethod(CustomerOtp, "update", async () => [0]),
    replaceMethod(CustomerOtp, "create", async (values: Record<string, unknown>) => {
      storedOtp = values;
      return values;
    }),
  );

  return {
    restore: () => restore.reverse().forEach((restoreMethod) => restoreMethod()),
    committed: () => committed,
    rolledBack: () => rolledBack,
    storedOtp: () => storedOtp,
    createdAccount: () => createdAccount,
  };
}

function mockLoginDatabase(account: Record<string, unknown> | null) {
  let queriedEmail: string | undefined;
  let persistedSession: Record<string, unknown> | undefined;
  const restore = [
    replaceMethod(sequelize, "query", async (sql: unknown) =>
      typeof sql === "string" && sql.startsWith("SELECT hits") ? [{ hits: 1 }] : [],
    ),
    replaceMethod(CustomerAccount, "findOne", async (options: { where?: { email?: string } }) => {
      queriedEmail = options.where?.email;
      return account;
    }),
    replaceMethod(CustomerSession, "create", async (values: Record<string, unknown>) => {
      persistedSession = values;
      return values;
    }),
  ];

  return {
    queriedEmail: () => queriedEmail,
    persistedSession: () => persistedSession,
    restore: () => restore.reverse().forEach((restoreMethod) => restoreMethod()),
  };
}

async function verifiedAccount(password: string): Promise<Record<string, unknown>> {
  return {
    id: 41,
    full_name: "Cliente",
    email: "cliente@gmail.com",
    status: "active",
    verified_at: new Date(),
    password_hash: await hashPassword(password),
  };
}

function withTestConfiguration(): () => void {
  const previous = {
    apiKey: process.env.RESEND_API_KEY,
    from: process.env.RESEND_FROM_EMAIL,
    jwtSecret: process.env.JWT_SECRET,
    provider: process.env.CUSTOMER_EMAIL_PROVIDER,
  };
  process.env.RESEND_API_KEY = "test-key-not-used-for-network";
  process.env.RESEND_FROM_EMAIL = "TramaModa <onboarding@resend.dev>";
  process.env.JWT_SECRET = "test-only-customer-auth-secret-with-at-least-32-characters";
  process.env.CUSTOMER_EMAIL_PROVIDER = "resend";
  return () => {
    if (previous.apiKey === undefined) delete process.env.RESEND_API_KEY;
    else process.env.RESEND_API_KEY = previous.apiKey;
    if (previous.from === undefined) delete process.env.RESEND_FROM_EMAIL;
    else process.env.RESEND_FROM_EMAIL = previous.from;
    if (previous.jwtSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = previous.jwtSecret;
    if (previous.provider === undefined) delete process.env.CUSTOMER_EMAIL_PROVIDER;
    else process.env.CUSTOMER_EMAIL_PROVIDER = previous.provider;
  };
}

const registrationInput = {
  name: "Cliente",
  email: "cliente@example.com",
  password: "frase de prueba segura",
  termsAccepted: true,
  ip: "127.0.0.1",
};

test("register commits a hashed OTP before sending it through the injected mailer", async () => {
  const restoreConfiguration = withTestConfiguration();
  const database = mockRegistrationDatabase();
  let emailedCode = "";
  let mailObservedCommit = false;
  const mailer: CustomerEmailSender = {
    sendVerification: async ({ code }) => {
      emailedCode = code;
      mailObservedCommit = database.committed();
    },
  };

  try {
    const result = await new CustomerAuthService(mailer).register(registrationInput);
    const storedOtp = database.storedOtp();

    assert.equal(result.message.includes("no confirmamos"), true);
    assert.equal(database.committed(), true);
    assert.equal(mailObservedCommit, true);
    assert.match(emailedCode, /^\d{6}$/);
    assert.equal(storedOtp?.code_hash, otpDigest(41, "verify_email", emailedCode));
    assert.notEqual(storedOtp?.code_hash, emailedCode);
    const storedHash = database.createdAccount()?.password_hash;
    if (typeof storedHash !== "string") assert.fail("Registration did not persist a password hash.");
    assert.equal(await comparePassword(registrationInput.password, storedHash), true);
  } finally {
    database.restore();
    restoreConfiguration();
  }
});

test("re-registering a pending account updates its password before issuing the new OTP", async () => {
  const restoreConfiguration = withTestConfiguration();
  const previousPassword = "frase de clave inicial";
  const nextPassword = "frase de clave actualizada";
  const existingAccount: Record<string, unknown> = {
    id: 41,
    full_name: "Cliente",
    email: "cliente@gmail.com",
    status: "pending",
    verified_at: null,
    password_hash: await hashPassword(previousPassword),
    update: async (values: Record<string, unknown>) => {
      Object.assign(existingAccount, values);
    },
  };
  const database = mockRegistrationDatabase({ existingAccount });
  let mailedCode = "";
  let mailObservedCommit = false;

  try {
    await new CustomerAuthService({
      sendVerification: async ({ code }) => {
        mailedCode = code;
        mailObservedCommit = database.committed();
      },
    }).register({ ...registrationInput, email: "CLIENTE@gmail.com", password: nextPassword });

    const storedHash = existingAccount.password_hash;
    if (typeof storedHash !== "string") assert.fail("Updated password hash was not persisted.");
    assert.equal(await comparePassword(nextPassword, storedHash), true);
    assert.equal(await comparePassword(previousPassword, storedHash), false);
    assert.equal(database.storedOtp()?.account_id, 41);
    assert.match(mailedCode, /^\d{6}$/);
    assert.equal(mailObservedCommit, true);
  } finally {
    database.restore();
    restoreConfiguration();
  }
});

test("re-registration does not replace the password of an already active account", async () => {
  const restoreConfiguration = withTestConfiguration();
  const previousPassword = "frase de clave inicial";
  const existingHash = await hashPassword(previousPassword);
  const activeAccount: Record<string, unknown> = {
    id: 41,
    full_name: "Cliente",
    email: "cliente@gmail.com",
    status: "active",
    verified_at: new Date(),
    password_hash: existingHash,
    update: async () => {
      assert.fail("Active account must not be updated by registration.");
    },
  };
  const database = mockRegistrationDatabase({ existingAccount: activeAccount });
  let sendCount = 0;

  try {
    await new CustomerAuthService({
      sendVerification: async () => {
        sendCount += 1;
      },
    }).register({
      ...registrationInput,
      email: "cliente@gmail.com",
      password: "frase de clave nueva",
    });

    assert.equal(activeAccount.password_hash, existingHash);
    assert.equal(sendCount, 0);
    assert.equal(database.committed(), true);
  } finally {
    database.restore();
    restoreConfiguration();
  }
});

test("a provider failure is logged safely and does not undo a committed pending registration", async () => {
  const restoreConfiguration = withTestConfiguration();
  const database = mockRegistrationDatabase();
  const previousConsoleError = Object.getOwnPropertyDescriptor(console, "error");
  const logs: unknown[][] = [];
  Object.defineProperty(console, "error", {
    configurable: true,
    value: (...values: unknown[]) => logs.push(values),
  });
  const mailer: CustomerEmailSender = {
    sendVerification: async () => {
      throw Object.assign(new Error("private provider response"), { code: "validation_error" });
    },
  };

  try {
    const result = await new CustomerAuthService(mailer).register(registrationInput);
    const serializedLogs = JSON.stringify(logs);

    assert.equal(database.committed(), true);
    assert.equal(result.message.includes("no confirmamos"), true);
    assert.equal(serializedLogs.includes("private provider response"), false);
    assert.equal(serializedLogs.includes("test-key-not-used-for-network"), false);
    assert.equal(serializedLogs.includes("code"), false);
  } finally {
    database.restore();
    restoreConfiguration();
    if (previousConsoleError) Object.defineProperty(console, "error", previousConsoleError);
    else Reflect.deleteProperty(console, "error");
  }
});

test("a database connection error propagates without opening a registration transaction", async () => {
  const restoreConfiguration = withTestConfiguration();
  const connectionError = Object.assign(new Error("connection details must not be exposed"), {
    code: "ECONNRESET",
  });
  const database = mockRegistrationDatabase({ queryError: connectionError });

  try {
    await assert.rejects(
      new CustomerAuthService({ sendVerification: async () => undefined }).register(registrationInput),
      (error: unknown) => error === connectionError,
    );
    assert.equal(database.committed(), false);
    assert.equal(database.rolledBack(), false);
  } finally {
    database.restore();
    restoreConfiguration();
  }
});

test("does not send an email when OTP issuance fails", async () => {
  const restoreConfiguration = withTestConfiguration();
  const previousExpiration = process.env.OTP_EXPIRATION_MINUTES;
  process.env.OTP_EXPIRATION_MINUTES = "invalid";
  const database = mockRegistrationDatabase();
  let sendCount = 0;

  try {
    await assert.rejects(
      new CustomerAuthService({
        sendVerification: async () => {
          sendCount += 1;
        },
      }).register(registrationInput),
      (error: unknown) => error instanceof AppError && error.statusCode === 503,
    );
    assert.equal(sendCount, 0);
    assert.equal(database.committed(), false);
    assert.equal(database.rolledBack(), true);
  } finally {
    database.restore();
    if (previousExpiration === undefined) delete process.env.OTP_EXPIRATION_MINUTES;
    else process.env.OTP_EXPIRATION_MINUTES = previousExpiration;
    restoreConfiguration();
  }
});

test("missing Resend configuration returns a controlled 503 before database access", async () => {
  const restoreConfiguration = withTestConfiguration();
  const previousKey = process.env.RESEND_API_KEY;
  const previousFrom = process.env.RESEND_FROM_EMAIL;
  delete process.env.RESEND_API_KEY;
  delete process.env.RESEND_FROM_EMAIL;
  const database = mockRegistrationDatabase({
    queryError: new Error("the database should not be reached"),
  });

  try {
    await assert.rejects(
      new CustomerAuthService({ sendVerification: async () => undefined }).register(registrationInput),
      (error: unknown) => error instanceof AppError && error.statusCode === 503,
    );
    assert.equal(database.committed(), false);
    assert.equal(database.rolledBack(), false);
  } finally {
    database.restore();
    if (previousKey === undefined) delete process.env.RESEND_API_KEY;
    else process.env.RESEND_API_KEY = previousKey;
    if (previousFrom === undefined) delete process.env.RESEND_FROM_EMAIL;
    else process.env.RESEND_FROM_EMAIL = previousFrom;
    restoreConfiguration();
  }
});

test("verification activates the pending account and consumes its OTP", async () => {
  const restoreConfiguration = withTestConfiguration();
  let committed = false;
  let rolledBack = false;
  let otpUpdate: Record<string, unknown> | undefined;
  const account: {
    id: number;
    email: string;
    status: string;
    verified_at: Date | null;
    update: (values: Record<string, unknown>) => Promise<void>;
  } = {
    id: 41,
    email: "cliente@example.com",
    status: "pending",
    verified_at: null,
    update: async (values) => {
      Object.assign(account, values);
    },
  };
  const otp = {
    id: 9,
    account_id: 41,
    purpose: "verify_email",
    code_hash: otpDigest(41, "verify_email", "031947"),
    attempts: 0,
    expires_at: new Date(Date.now() + 60_000),
    consumed_at: null,
  };
  const transaction = {
    LOCK: { UPDATE: "UPDATE" },
    commit: async () => {
      committed = true;
    },
    rollback: async () => {
      rolledBack = true;
    },
  };
  const restore = [
    replaceMethod(sequelize, "transaction", async () => transaction),
    replaceMethod(sequelize, "query", async (sql: unknown) =>
      typeof sql === "string" && sql.startsWith("SELECT hits") ? [{ hits: 1 }] : [],
    ),
    replaceMethod(CustomerAccount, "findOne", async () => account),
    replaceMethod(CustomerOtp, "findOne", async () => otp),
    replaceMethod(CustomerOtp, "update", async (values: Record<string, unknown>) => {
      otpUpdate = values;
      return [1];
    }),
  ];

  try {
    const result = await new CustomerAuthService({
      sendVerification: async () => undefined,
    }).verifyEmail({ email: account.email, code: "031947", ip: "127.0.0.1" });

    assert.equal(result.message, "Correo verificado. Ya puedes iniciar sesión.");
    assert.equal(account.status, "active");
    assert.ok(account.verified_at instanceof Date);
    assert.equal(otpUpdate?.consumed_at instanceof Date, true);
    assert.equal(committed, true);
    assert.equal(rolledBack, false);
  } finally {
    restore.reverse().forEach((restoreMethod) => restoreMethod());
    restoreConfiguration();
  }
});

test("login accepts the registered password, normalizes email, and persists only a session hash", async () => {
  const restoreConfiguration = withTestConfiguration();
  const password = "frase segura para cliente";
  const account = await verifiedAccount(password);
  const database = mockLoginDatabase(account);

  try {
    const result = await new CustomerAuthService({
      sendVerification: async () => undefined,
    }).login({ email: "  CLIENTE@GMAIL.COM ", password, ip: "127.0.0.1" });
    const persistedSession = database.persistedSession();

    assert.equal(database.queriedEmail(), "cliente@gmail.com");
    assert.equal(result.profile.status, "active");
    assert.equal(result.profile.verifiedAt instanceof Date, true);
    assert.equal(persistedSession?.account_id, 41);
    assert.equal(persistedSession?.status, "active");
    assert.equal(persistedSession?.token_hash, sha256Hex(result.sessionToken));
    assert.notEqual(persistedSession?.token_hash, result.sessionToken);
  } finally {
    database.restore();
    restoreConfiguration();
  }
});

test("login rejects a wrong password and does not persist a session", async () => {
  const restoreConfiguration = withTestConfiguration();
  const database = mockLoginDatabase(await verifiedAccount("frase segura para cliente"));

  try {
    await assert.rejects(
      new CustomerAuthService({ sendVerification: async () => undefined }).login({
        email: "cliente@gmail.com",
        password: "otra frase segura incorrecta",
      }),
      (error: unknown) => error instanceof AppError && error.statusCode === 401,
    );
    assert.equal(database.persistedSession(), undefined);
  } finally {
    database.restore();
    restoreConfiguration();
  }
});

test("login rejects unverified, suspended, and nonexistent accounts", async (context) => {
  const password = "frase segura para cliente";
  const scenarios = [
    { name: "unverified account", status: "pending", verified_at: null },
    { name: "suspended account", status: "suspended", verified_at: new Date() },
    { name: "missing account", status: undefined, verified_at: undefined },
  ];

  for (const scenario of scenarios) {
    await context.test(scenario.name, async () => {
      const restoreConfiguration = withTestConfiguration();
      const existing = await verifiedAccount(password);
      const account =
        scenario.status === undefined
          ? null
          : { ...existing, status: scenario.status, verified_at: scenario.verified_at };
      const database = mockLoginDatabase(account);

      try {
        await assert.rejects(
          new CustomerAuthService({ sendVerification: async () => undefined }).login({
            email: "cliente@gmail.com",
            password,
          }),
          (error: unknown) => error instanceof AppError && error.statusCode === 401,
        );
        assert.equal(database.persistedSession(), undefined);
      } finally {
        database.restore();
        restoreConfiguration();
      }
    });
  }
});

test("an internal insert failure rolls back the registration transaction", async () => {
  const restoreConfiguration = withTestConfiguration();
  const database = mockRegistrationDatabase({
    accountCreateError: new Error("internal database detail"),
  });

  try {
    await assert.rejects(
      new CustomerAuthService({ sendVerification: async () => undefined }).register(registrationInput),
      /internal database detail/,
    );
    assert.equal(database.committed(), false);
    assert.equal(database.rolledBack(), true);
  } finally {
    database.restore();
    restoreConfiguration();
  }
});
