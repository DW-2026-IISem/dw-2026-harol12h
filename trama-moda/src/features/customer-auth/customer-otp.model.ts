import { DataTypes, Model } from "sequelize";
import { sequelize } from "../../database/db";

export class CustomerOtp extends Model {
  public id!: number;
  public account_id!: number;
  public purpose!: "verify_email";
  public code_hash!: string;
  public attempts!: number;
  public expires_at!: Date;
  public consumed_at!: Date | null;
  public readonly createdAt!: Date;
  public readonly updatedAt!: Date;
}

CustomerOtp.init(
  {
    account_id: { type: DataTypes.INTEGER, allowNull: false },
    purpose: { type: DataTypes.ENUM("verify_email"), allowNull: false },
    code_hash: { type: DataTypes.STRING(64), allowNull: false },
    attempts: { type: DataTypes.TINYINT.UNSIGNED, allowNull: false, defaultValue: 0 },
    expires_at: { type: DataTypes.DATE, allowNull: false },
    consumed_at: { type: DataTypes.DATE, allowNull: true },
  },
  {
    sequelize,
    modelName: "CustomerOtp",
    tableName: "customer_email_otps",
    timestamps: true,
    indexes: [{ name: "ix_customer_email_otps_account_purpose", fields: ["account_id", "purpose"] }],
  },
);
