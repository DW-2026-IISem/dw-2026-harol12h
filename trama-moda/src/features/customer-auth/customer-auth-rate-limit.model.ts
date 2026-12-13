import { DataTypes, Model } from "sequelize";
import { sequelize } from "../../database/db";

export class CustomerAuthRateLimit extends Model {
  public bucket_hash!: string;
  public hits!: number;
  public window_started_at!: Date;
  public readonly createdAt!: Date;
  public readonly updatedAt!: Date;
}

CustomerAuthRateLimit.init(
  {
    bucket_hash: { type: DataTypes.STRING(64), allowNull: false, primaryKey: true },
    hits: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, defaultValue: 0 },
    window_started_at: { type: DataTypes.DATE, allowNull: false },
  },
  {
    sequelize,
    modelName: "CustomerAuthRateLimit",
    tableName: "customer_auth_rate_limits",
    timestamps: true,
  },
);
