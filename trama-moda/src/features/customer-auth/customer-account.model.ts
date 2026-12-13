import { DataTypes, Model } from "sequelize";
import { sequelize } from "../../database/db";

export type CustomerAccountStatus = "pending" | "active" | "suspended";

export class CustomerAccount extends Model {
  public id!: number;
  public client_id!: number | null;
  public full_name!: string;
  public email!: string;
  public password_hash!: string;
  public status!: CustomerAccountStatus;
  public verified_at!: Date | null;
  public terms_accepted_at!: Date | null;
  public terms_version!: string | null;
  public readonly createdAt!: Date;
  public readonly updatedAt!: Date;
}

CustomerAccount.init(
  {
    client_id: { type: DataTypes.INTEGER, allowNull: true, unique: "uq_customer_accounts_client_id" },
    full_name: { type: DataTypes.STRING(120), allowNull: false },
    email: { type: DataTypes.STRING(150), allowNull: false, unique: "uq_customer_accounts_email" },
    password_hash: { type: DataTypes.STRING(255), allowNull: false },
    status: {
      type: DataTypes.ENUM("pending", "active", "suspended"),
      allowNull: false,
      defaultValue: "pending",
    },
    verified_at: { type: DataTypes.DATE, allowNull: true },
    terms_accepted_at: { type: DataTypes.DATE, allowNull: true },
    terms_version: { type: DataTypes.STRING(32), allowNull: true },
  },
  {
    sequelize,
    modelName: "CustomerAccount",
    tableName: "customer_accounts",
    timestamps: true,
    hooks: {
      beforeValidate: (account: CustomerAccount) => {
        if (account.email) account.email = account.email.trim().toLowerCase();
        if (account.full_name) account.full_name = account.full_name.trim();
      },
    },
  },
);
