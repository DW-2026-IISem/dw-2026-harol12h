import assert from "node:assert/strict";
import test from "node:test";
import { AppError } from "../../shared/errors/app-error";
import {
  ConfiguredCustomerEmailSender,
  CustomerEmailConfigurationError,
  CustomerEmailDeliveryError,
  MailpitEmailProvider,
  ResendEmailProvider,
  selectCustomerEmailProvider,
  validateCustomerEmailProviderConfiguration,
} from "./customer-email.service";

process.env.RESEND_API_KEY = "test-api-key-not-used-for-network";
process.env.RESEND_FROM_EMAIL = "TramaModa <onboarding@resend.dev>";

const verificationInput = {
  recipient: "cliente@example.com",
  name: "<script>alert(1)</script>",
  code: "031947",
  expirationMinutes: 10,
};

test("defaults development to Mailpit and production to Resend", () => {
  assert.equal(selectCustomerEmailProvider({ NODE_ENV: "development" }), "mailpit");
  assert.equal(selectCustomerEmailProvider({ NODE_ENV: "production" }), "resend");
  assert.equal(
    selectCustomerEmailProvider({
      NODE_ENV: "development",
      CUSTOMER_EMAIL_PROVIDER: "resend",
    }),
    "resend",
  );
  assert.throws(
    () => selectCustomerEmailProvider({ NODE_ENV: "test" }),
    CustomerEmailConfigurationError,
  );
});

test("rejects Mailpit in production with a clear configuration error", () => {
  assert.throws(
    () =>
      validateCustomerEmailProviderConfiguration({
        NODE_ENV: "production",
        CUSTOMER_EMAIL_PROVIDER: "mailpit",
      }),
    (error: unknown) =>
      error instanceof CustomerEmailConfigurationError &&
      error.message.includes("not allowed") &&
      error.message.includes("NODE_ENV=production"),
  );
});

test("rejects a non-loopback Mailpit host to prevent real SMTP delivery", () => {
  assert.throws(
    () =>
      validateCustomerEmailProviderConfiguration({
        NODE_ENV: "development",
        CUSTOMER_EMAIL_PROVIDER: "mailpit",
        MAILPIT_HOST: "smtp.example.com",
      }),
    (error: unknown) =>
      error instanceof CustomerEmailConfigurationError &&
      error.message.includes("Mailpit SMTP configuration is invalid"),
  );
});

test("configured sender selects exactly one provider without fallback", async () => {
  const selected: string[] = [];
  const sender = new ConfiguredCustomerEmailSender(
    { NODE_ENV: "development" },
    {
      mailpit: () => ({
        sendVerification: async () => {
          selected.push("mailpit");
        },
      }),
      resend: () => ({
        sendVerification: async () => {
          selected.push("resend");
        },
      }),
    },
  );

  await sender.sendVerification(verificationInput);
  assert.deepEqual(selected, ["mailpit"]);

  const productionSelection: string[] = [];
  const productionSender = new ConfiguredCustomerEmailSender(
    {
      NODE_ENV: "production",
      CUSTOMER_EMAIL_PROVIDER: "resend",
      RESEND_API_KEY: "fake-key-not-used-for-network",
      RESEND_FROM_EMAIL: "TramaModa <test@example.com>",
    },
    {
      mailpit: () => ({
        sendVerification: async () => {
          productionSelection.push("mailpit");
        },
      }),
      resend: () => ({
        sendVerification: async () => {
          productionSelection.push("resend");
        },
      }),
    },
  );
  await productionSender.sendVerification(verificationInput);
  assert.deepEqual(productionSelection, ["resend"]);

  const fallbackAttempts: string[] = [];
  const failingMailpit = new ConfiguredCustomerEmailSender(
    { NODE_ENV: "development" },
    {
      mailpit: () => ({
        sendVerification: async () => {
          fallbackAttempts.push("mailpit");
          throw new CustomerEmailDeliveryError();
        },
      }),
      resend: () => ({
        sendVerification: async () => {
          fallbackAttempts.push("resend");
        },
      }),
    },
  );
  await assert.rejects(failingMailpit.sendVerification(verificationInput));
  assert.deepEqual(fallbackAttempts, ["mailpit"]);
});

test("sends a responsive verification message through a mocked Resend transport", async () => {
  let sent:
    | { from: string; to: string; subject: string; html: string; text: string }
    | undefined;
  let receivedKey = "";
  const sender = new ResendEmailProvider((apiKey) => {
    receivedKey = apiKey;
    return {
      send: async (message) => {
        sent = message;
        return { data: { id: "email-test-id" }, error: null };
      },
    };
  });

  await sender.sendVerification(verificationInput);

  assert.equal(receivedKey, "test-api-key-not-used-for-network");
  assert.equal(sent?.from, "TramaModa <onboarding@resend.dev>");
  assert.equal(sent?.to, "cliente@example.com");
  assert.match(sent?.html ?? "", /031947/);
  assert.match(sent?.html ?? "", /&lt;script&gt;/);
  assert.doesNotMatch(sent?.html ?? "", /<script>/);
  assert.match(sent?.html ?? "", /ignorar este mensaje/);
  assert.match(sent?.text ?? "", /031947/);
});

test("rejects missing Resend configuration before creating a transport", async () => {
  const previousApiKey = process.env.RESEND_API_KEY;
  const previousFrom = process.env.RESEND_FROM_EMAIL;
  delete process.env.RESEND_API_KEY;
  delete process.env.RESEND_FROM_EMAIL;
  let transportCreated = false;
  const sender = new ResendEmailProvider(() => {
    transportCreated = true;
    return { send: async () => ({ data: { id: "email-test-id" }, error: null }) };
  });

  try {
    await assert.rejects(
      sender.sendVerification({ ...verificationInput, name: "Cliente", code: "000003" }),
      (error: unknown) => error instanceof AppError && error.statusCode === 503,
    );
    assert.equal(transportCreated, false);
  } finally {
    if (previousApiKey === undefined) delete process.env.RESEND_API_KEY;
    else process.env.RESEND_API_KEY = previousApiKey;
    if (previousFrom === undefined) delete process.env.RESEND_FROM_EMAIL;
    else process.env.RESEND_FROM_EMAIL = previousFrom;
  }
});

test("rejects malformed or incomplete successful responses from Resend", async () => {
  for (const result of [undefined, null, {}, { data: null, error: null }]) {
    const sender = new ResendEmailProvider(() => ({
      send: async () => result,
    }));

    await assert.rejects(
      sender.sendVerification({ ...verificationInput, name: "Cliente", code: "000004" }),
      (error: unknown) =>
        error instanceof CustomerEmailDeliveryError &&
        error.message === "Email delivery failed",
    );
  }
});

test("surfaces provider delivery failures to the service layer", async () => {
  const sender = new ResendEmailProvider(() => ({
    send: async () => ({ error: new Error("provider internal detail") }),
  }));
  await assert.rejects(
    sender.sendVerification({ ...verificationInput, name: "Cliente", code: "000001" }),
    (error: unknown) =>
      error instanceof Error &&
      error.message === "Email delivery failed" &&
      error.name === "CustomerEmailDeliveryError",
  );
});

test("keeps safe provider status metadata while discarding its message", async () => {
  const sender = new ResendEmailProvider(() => ({
    send: async () => ({
      error: Object.assign(new Error("sensitive provider detail"), {
        statusCode: 403,
        name: "validation_error",
      }),
    }),
  }));
  await assert.rejects(
    sender.sendVerification({ ...verificationInput, name: "Cliente", code: "000002" }),
    (error: unknown) =>
      error instanceof Error &&
      error.name === "CustomerEmailDeliveryError" &&
      "providerStatus" in error &&
      error.providerStatus === 403 &&
      !error.message.includes("sensitive"),
  );
});

test("sends HTML and text to Mailpit over the configured non-TLS local SMTP transport", async () => {
  let transportOptions: { host: string; port: number; secure: boolean } | undefined;
  let message: { from: string; to: string; html: string; text: string } | undefined;
  const sender = new MailpitEmailProvider(
    (options) => {
      transportOptions = options;
      return {
        sendMail: async (payload) => {
          message = payload;
          return { accepted: ["cliente@example.com"], rejected: [] };
        },
      };
    },
    {
      MAILPIT_HOST: "127.0.0.1",
      MAILPIT_PORT: "1025",
      MAILPIT_SECURE: "false",
      MAILPIT_FROM_EMAIL: "TramaModa <no-reply@tramamoda.local>",
    },
  );

  await sender.sendVerification(verificationInput);

  assert.deepEqual(transportOptions, { host: "127.0.0.1", port: 1025, secure: false });
  assert.equal(message?.from, "TramaModa <no-reply@tramamoda.local>");
  assert.equal(message?.to, "cliente@example.com");
  assert.match(message?.html ?? "", /TRAMAMODA/);
  assert.match(message?.html ?? "", /031947/);
  assert.match(message?.text ?? "", /031947/);
  assert.match(message?.text ?? "", /10 minutos/);
});

test("normalizes SMTP connection failures without exposing provider messages", async () => {
  const sender = new MailpitEmailProvider(
    () => {
      throw Object.assign(new Error("smtp host and secret details"), { code: "ECONNECTION" });
    },
    {},
  );

  await assert.rejects(
    sender.sendVerification(verificationInput),
    (error: unknown) =>
      error instanceof CustomerEmailDeliveryError &&
      error.message === "Email delivery failed" &&
      error.providerCode === "ECONNECTION" &&
      !error.message.includes("secret"),
  );
});

test("normalizes SMTP send failures and rejected-recipient results", async () => {
  const sender = new MailpitEmailProvider(
    () => ({
      sendMail: async () => {
        throw Object.assign(new Error("smtp response contained sensitive data"), {
          responseCode: 550,
          code: "EENVELOPE",
        });
      },
    }),
    {},
  );
  await assert.rejects(
    sender.sendVerification(verificationInput),
    (error: unknown) =>
      error instanceof CustomerEmailDeliveryError &&
      error.providerStatus === 550 &&
      error.providerCode === "EENVELOPE" &&
      !error.message.includes("sensitive"),
  );

  const rejected = new MailpitEmailProvider(
    () => ({ sendMail: async () => ({ accepted: [], rejected: ["cliente@example.com"] }) }),
    {},
  );
  await assert.rejects(
    rejected.sendVerification(verificationInput),
    (error: unknown) => error instanceof CustomerEmailDeliveryError,
  );
});
