import { DataTypes, Model } from "sequelize";
import { sequelize } from "../../../database/db";

export class ProductCollection extends Model {
  public product_id!: number;
  public collection_id!: number;
}

ProductCollection.init(
  {
    product_id: {
      type: DataTypes.INTEGER,
      allowNull: false,
      primaryKey: true,
    },
    collection_id: {
      type: DataTypes.INTEGER,
      allowNull: false,
      primaryKey: true,
    },
  },
  {
    sequelize,
    tableName: "product_collections",
    timestamps: true,
  },
);
