import { DataTypes, Model } from "sequelize";
import { sequelize } from "../../../database/db";

export class ProductImage extends Model {
  public id!: number;
  public product_id!: number;
  public cloudinary_public_id!: string;
  public secure_url!: string;
  public alt_text!: string | null;
  public sort_order!: number;
  public is_primary!: boolean;
}

ProductImage.init(
  {
    product_id: {
      type: DataTypes.INTEGER,
      allowNull: false,
    },
    cloudinary_public_id: {
      type: DataTypes.STRING(255),
      allowNull: false,
    },
    secure_url: {
      type: DataTypes.STRING(2048),
      allowNull: false,
    },
    alt_text: {
      type: DataTypes.STRING(255),
      allowNull: true,
    },
    sort_order: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0,
    },
    is_primary: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
    },
  },
  {
    sequelize,
    tableName: "product_images",
    timestamps: true,
  },
);
