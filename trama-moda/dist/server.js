"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const config_1 = require("./config");
const db_1 = require("./database/db");
const customer_email_service_1 = require("./features/customer-auth/customer-email.service");
async function main() {
    (0, customer_email_service_1.validateCustomerEmailProviderConfiguration)();
    const isConnected = await (0, db_1.testConnection)();
    if (!isConnected) {
        throw new Error("No se pudo conectar con la base de datos; el servidor no se iniciará.");
    }
    await (0, db_1.syncDatabase)();
    const app = new config_1.App();
    await app.listen();
}
void main().catch((error) => {
    const details = typeof error === "object" && error !== null
        ? error
        : {};
    const rawCode = typeof details.code === "string" ? details.code : undefined;
    const errorCode = rawCode && /^[A-Za-z0-9_-]{1,48}$/.test(rawCode) ? rawCode : undefined;
    console.error("[server] startup failed", {
        errorType: error instanceof Error ? error.name : "UnknownError",
        ...(error instanceof customer_email_service_1.CustomerEmailConfigurationError
            ? { configurationError: error.message }
            : {}),
        ...(errorCode ? { errorCode } : {}),
    });
    process.exitCode = 1;
});
//# sourceMappingURL=server.js.map