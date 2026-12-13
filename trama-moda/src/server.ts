import { App } from "./config";
import { testConnection, syncDatabase } from "./database/db";
import {
  CustomerEmailConfigurationError,
  validateCustomerEmailProviderConfiguration,
} from "./features/customer-auth/customer-email.service";

async function main() {
  validateCustomerEmailProviderConfiguration();
  const isConnected = await testConnection();

  if (!isConnected) {
    throw new Error("No se pudo conectar con la base de datos; el servidor no se iniciará.");
  }

  await syncDatabase();

  const app = new App();
  await app.listen();
}

void main().catch((error: unknown) => {
  const details =
    typeof error === "object" && error !== null
      ? (error as { code?: unknown })
      : {};
  const rawCode = typeof details.code === "string" ? details.code : undefined;
  const errorCode =
    rawCode && /^[A-Za-z0-9_-]{1,48}$/.test(rawCode) ? rawCode : undefined;
  console.error("[server] startup failed", {
    errorType: error instanceof Error ? error.name : "UnknownError",
    ...(error instanceof CustomerEmailConfigurationError
      ? { configurationError: error.message }
      : {}),
    ...(errorCode ? { errorCode } : {}),
  });
  process.exitCode = 1;
});
