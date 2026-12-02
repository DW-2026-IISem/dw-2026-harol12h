"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ProductCollection = void 0;
const sequelize_1 = require("sequelize");
const db_1 = require("../../../database/db");
class ProductCollection extends sequelize_1.Model {
}
exports.ProductCollection = ProductCollection;
ProductCollection.init({
    product_id: {
        type: sequelize_1.DataTypes.INTEGER,
        allowNull: false,
        primaryKey: true,
    },
    collection_id: {
        type: sequelize_1.DataTypes.INTEGER,
        allowNull: false,
        primaryKey: true,
    },
}, {
    sequelize: db_1.sequelize,
    tableName: "product_collections",
    timestamps: true,
});
//# sourceMappingURL=product-collection.model.js.map