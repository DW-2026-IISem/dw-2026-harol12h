"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ProductImage = void 0;
const sequelize_1 = require("sequelize");
const db_1 = require("../../../database/db");
class ProductImage extends sequelize_1.Model {
}
exports.ProductImage = ProductImage;
ProductImage.init({
    product_id: {
        type: sequelize_1.DataTypes.INTEGER,
        allowNull: false,
    },
    cloudinary_public_id: {
        type: sequelize_1.DataTypes.STRING(255),
        allowNull: false,
    },
    secure_url: {
        type: sequelize_1.DataTypes.STRING(2048),
        allowNull: false,
    },
    alt_text: {
        type: sequelize_1.DataTypes.STRING(255),
        allowNull: true,
    },
    sort_order: {
        type: sequelize_1.DataTypes.INTEGER,
        allowNull: false,
        defaultValue: 0,
    },
    is_primary: {
        type: sequelize_1.DataTypes.BOOLEAN,
        allowNull: false,
        defaultValue: false,
    },
}, {
    sequelize: db_1.sequelize,
    tableName: "product_images",
    timestamps: true,
});
//# sourceMappingURL=product-image.model.js.map