"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const sequelize_1 = require("sequelize");
const sequelize_2 = require("sequelize");
const db_1 = require("../db");
async function tableExists(tableName) {
    const tables = await db_1.sequelize.query(`SELECT TABLE_NAME AS table_name
     FROM information_schema.TABLES
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = :tableName`, { replacements: { tableName }, type: sequelize_1.QueryTypes.SELECT });
    return tables.length > 0;
}
async function migrateCommercialCatalog() {
    try {
        await db_1.sequelize.authenticate();
        const qi = db_1.sequelize.getQueryInterface();
        const productColumns = await qi.describeTable("products");
        if (!productColumns.commercial_gender) {
            await qi.addColumn("products", "commercial_gender", {
                type: sequelize_2.DataTypes.ENUM("hombre", "mujer", "unisex"),
                allowNull: true,
                defaultValue: null,
            });
        }
        if (!productColumns.is_featured) {
            await qi.addColumn("products", "is_featured", {
                type: sequelize_2.DataTypes.BOOLEAN,
                allowNull: false,
                defaultValue: false,
            });
        }
        const variantColumns = await qi.describeTable("variants");
        if (!variantColumns.talla) {
            await qi.addColumn("variants", "talla", { type: sequelize_2.DataTypes.STRING(20), allowNull: true });
        }
        if (!variantColumns.color) {
            await qi.addColumn("variants", "color", { type: sequelize_2.DataTypes.STRING(50), allowNull: true });
        }
        if (!variantColumns.sku) {
            await qi.addColumn("variants", "sku", { type: sequelize_2.DataTypes.STRING(100), allowNull: true });
        }
        if (!(await tableExists("product_collections"))) {
            await qi.sequelize.query(`CREATE TABLE product_collections (
          product_id INT NOT NULL,
          collection_id INT NOT NULL,
          createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
          updatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          PRIMARY KEY (product_id, collection_id),
          CONSTRAINT fk_product_collections_product
            FOREIGN KEY (product_id) REFERENCES products(id)
            ON UPDATE CASCADE ON DELETE CASCADE,
          CONSTRAINT fk_product_collections_collection
            FOREIGN KEY (collection_id) REFERENCES collections(id)
            ON UPDATE CASCADE ON DELETE CASCADE
        ) ENGINE=InnoDB`);
        }
        if (!(await tableExists("product_images"))) {
            await qi.sequelize.query(`CREATE TABLE product_images (
          id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
          product_id INT NOT NULL,
          cloudinary_public_id VARCHAR(255) NOT NULL,
          secure_url VARCHAR(2048) NOT NULL,
          alt_text VARCHAR(255) NULL,
          sort_order INT NOT NULL DEFAULT 0,
          is_primary BOOLEAN NOT NULL DEFAULT FALSE,
          createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
          updatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          CONSTRAINT fk_product_images_product
            FOREIGN KEY (product_id) REFERENCES products(id)
            ON UPDATE CASCADE ON DELETE CASCADE,
          INDEX idx_product_images_product (product_id),
          INDEX idx_product_images_primary (product_id, is_primary)
        ) ENGINE=InnoDB`);
        }
        const variantIndexes = await qi.showIndex("variants");
        if (!variantIndexes.some((index) => index.name === "uq_variants_product_sku")) {
            const duplicateSkus = await db_1.sequelize.query(`SELECT COUNT(*) AS duplicateCount
         FROM (
           SELECT product_id, sku
           FROM variants
           WHERE sku IS NOT NULL AND sku <> ''
           GROUP BY product_id, sku
           HAVING COUNT(*) > 1
         ) duplicates`, { type: sequelize_1.QueryTypes.SELECT });
            if (Number(duplicateSkus[0]?.duplicateCount ?? 0) > 0) {
                throw new Error("Existen SKUs duplicados por producto; no se creó el índice único.");
            }
            await qi.addIndex("variants", ["product_id", "sku"], {
                name: "uq_variants_product_sku",
                unique: true,
            });
        }
        const inventoryIndexes = await qi.showIndex("inventories");
        if (!inventoryIndexes.some((index) => index.name === "uq_inventories_variant_branch")) {
            const duplicateInventory = await db_1.sequelize.query(`SELECT COUNT(*) AS duplicateCount
         FROM (
           SELECT variantId, branchId
           FROM inventories
           GROUP BY variantId, branchId
           HAVING COUNT(*) > 1
         ) duplicates`, { type: sequelize_1.QueryTypes.SELECT });
            if (Number(duplicateInventory[0]?.duplicateCount ?? 0) > 0) {
                throw new Error("Existen registros de inventario duplicados por variante y sucursal; no se creó el índice único.");
            }
            await qi.addIndex("inventories", ["variantId", "branchId"], {
                name: "uq_inventories_variant_branch",
                unique: true,
            });
        }
        console.log("Migración del catálogo comercial completada y verificada.");
    }
    catch (error) {
        console.error("No se pudo completar la migración del catálogo comercial:", error);
        process.exitCode = 1;
    }
    finally {
        await db_1.sequelize.close();
    }
}
void migrateCommercialCatalog();
//# sourceMappingURL=20261202-add-commercial-catalog.js.map