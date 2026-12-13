import { DataTypes, Model } from "sequelize";
import { sequelize } from "../../database/db";

export class CustomerSession extends Model {
  public id!: number;
  public account_id!: number;
  public token_hash!: string;
  public family_id!: string;
  public expires_at!: Date;
  public status!: "active" | "inactive";
  public readonly createdAt!: Date;
  public readonly updatedAt!: Date;
}

CustomerSession.init(
  {
    account_id: { type: DataTypes.INTEGER, allowNull: false },
    token_hash: { type: DataTypes.STRING(64), allowNull: false, unique: "uq_customer_sessions_token_hash" },
    family_id: { type: DataTypes.STRING(36), allowNull: false },
    expires_at: { type: DataTypes.DATE, allowNull: false },
    status: { type: DataTypes.ENUM("active", "inactive"), allowNull: false, defaultValue: "active" },
  },
  {
    sequelize,
    modelName: "CustomerSession",
    tableName: "customer_sessions",
    timestamps: true,
    indexes: [
      { name: "ix_customer_sessions_account_id", fields: ["account_id"] },
      { name: "ix_customer_sessions_family_id", fields: ["family_id"] },
    ],
  },
);
