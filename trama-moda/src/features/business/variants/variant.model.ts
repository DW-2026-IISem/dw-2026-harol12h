import { DataTypes, Model } from "sequelize";
import { sequelize } from "../../../database/db";

export interface VariantI {
  id?: number;
  nombre: string;
  descripcion?: string;
  product_id?: number | null;
  talla?: string | null;
  color?: string | null;
  sku?: string | null;
  is_active: boolean;
  createdAt?: Date;
  updatedAt?: Date;
}

export class Variant extends Model implements VariantI {
  public id!: number;
  public nombre!: string;
  public descripcion!: string;
  public product_id!: number | null;
  public talla!: string | null;
  public color!: string | null;
  public sku!: string | null;
  public is_active!: boolean;
  public readonly createdAt!: Date;
  public readonly updatedAt!: Date;
}

Variant.init(
  {
    nombre: {
      type: DataTypes.STRING,
      allowNull: false
    },
    descripcion: {
      type: DataTypes.TEXT,
      allowNull: true
    },
    product_id: {
      type: DataTypes.INTEGER,
      allowNull: true,
      references: { model: "products", key: "id" },
      onUpdate: "CASCADE",
      onDelete: "SET NULL"
    },
    talla: {
      type: DataTypes.STRING(20),
      allowNull: true
    },
    color: {
      type: DataTypes.STRING(50),
      allowNull: true
    },
    sku: {
      type: DataTypes.STRING(100),
      allowNull: true
    },
    is_active: {
      type: DataTypes.BOOLEAN,
      defaultValue: true
    }
  },
  {
    sequelize,
    tableName: "variants",
    timestamps: true
  }
);
