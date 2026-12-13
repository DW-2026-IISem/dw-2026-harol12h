import { DataTypes } from "sequelize";
import { sequelize } from "../db";

async function addCustomerTermsColumns(): Promise<void> {
  try {
    await sequelize.authenticate();
    const queryInterface = sequelize.getQueryInterface();
    const columns = await queryInterface.describeTable("customer_accounts");

    if (!columns.terms_accepted_at) {
      await queryInterface.addColumn("customer_accounts", "terms_accepted_at", {
        type: DataTypes.DATE,
        allowNull: true,
      });
    }

    if (!columns.terms_version) {
      await queryInterface.addColumn("customer_accounts", "terms_version", {
        type: DataTypes.STRING(32),
        allowNull: true,
      });
    }

    console.log("Customer terms acceptance columns are present.");
  } catch (error) {
    console.error("Customer terms migration failed.", {
      cause: error instanceof Error ? error.name : "UnknownError",
    });
    process.exitCode = 1;
  } finally {
    await sequelize.close();
  }
}

void addCustomerTermsColumns();
