import { QueryTypes } from "sequelize";
import { sequelize } from "../db";

interface TableInfo {
  table_name: string;
}

async function tableExists(tableName: string): Promise<boolean> {
  const tables = await sequelize.query<TableInfo>(
    `SELECT TABLE_NAME AS table_name
     FROM information_schema.TABLES
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = :tableName`,
    { replacements: { tableName }, type: QueryTypes.SELECT },
  );
  return tables.length > 0;
}

async function createTableIfMissing(tableName: string, sql: string): Promise<void> {
  if (!(await tableExists(tableName))) await sequelize.query(sql);
}

async function migrateCustomerAuth(): Promise<void> {
  try {
    await sequelize.authenticate();
    await createTableIfMissing(
      "customer_accounts",
      `CREATE TABLE customer_accounts (
        id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
        client_id INT NULL,
        full_name VARCHAR(120) NOT NULL,
        email VARCHAR(150) NOT NULL,
        password_hash VARCHAR(255) NOT NULL,
        status ENUM('pending','active','suspended') NOT NULL DEFAULT 'pending',
        verified_at DATETIME NULL,
        terms_accepted_at DATETIME NOT NULL,
        terms_version VARCHAR(32) NOT NULL,
        createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        UNIQUE KEY uq_customer_accounts_email (email),
        UNIQUE KEY uq_customer_accounts_client_id (client_id),
        CONSTRAINT fk_customer_accounts_client
          FOREIGN KEY (client_id) REFERENCES clients(id)
          ON UPDATE CASCADE ON DELETE SET NULL
      ) ENGINE=InnoDB`,
    );
    await createTableIfMissing(
      "customer_email_otps",
      `CREATE TABLE customer_email_otps (
        id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
        account_id INT NOT NULL,
        purpose ENUM('verify_email') NOT NULL,
        code_hash CHAR(64) NOT NULL,
        attempts TINYINT UNSIGNED NOT NULL DEFAULT 0,
        expires_at DATETIME NOT NULL,
        consumed_at DATETIME NULL,
        createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        INDEX ix_customer_email_otps_account_purpose (account_id, purpose),
        CONSTRAINT fk_customer_email_otps_account
          FOREIGN KEY (account_id) REFERENCES customer_accounts(id)
          ON UPDATE CASCADE ON DELETE CASCADE
      ) ENGINE=InnoDB`,
    );
    await createTableIfMissing(
      "customer_sessions",
      `CREATE TABLE customer_sessions (
        id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
        account_id INT NOT NULL,
        token_hash CHAR(64) NOT NULL,
        family_id CHAR(36) NOT NULL,
        expires_at DATETIME NOT NULL,
        status ENUM('active','inactive') NOT NULL DEFAULT 'active',
        createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        UNIQUE KEY uq_customer_sessions_token_hash (token_hash),
        INDEX ix_customer_sessions_account_id (account_id),
        INDEX ix_customer_sessions_family_id (family_id),
        CONSTRAINT fk_customer_sessions_account
          FOREIGN KEY (account_id) REFERENCES customer_accounts(id)
          ON UPDATE CASCADE ON DELETE CASCADE
      ) ENGINE=InnoDB`,
    );
    await createTableIfMissing(
      "customer_auth_rate_limits",
      `CREATE TABLE customer_auth_rate_limits (
        bucket_hash CHAR(64) NOT NULL PRIMARY KEY,
        hits INT UNSIGNED NOT NULL DEFAULT 0,
        window_started_at DATETIME NOT NULL,
        createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      ) ENGINE=InnoDB`,
    );
    console.log("Customer authentication tables created or already present.");
  } catch (error) {
    console.error("Customer authentication migration failed.", {
      cause: error instanceof Error ? error.name : "UnknownError",
    });
    process.exitCode = 1;
  } finally {
    await sequelize.close();
  }
}

void migrateCustomerAuth();
