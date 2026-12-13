"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ProductController = void 0;
const category_model_1 = require("../category/category.model");
const product_model_1 = require("./product.model");
const supplier_model_1 = require("../supplier/supplier.model");
const variant_model_1 = require("../variants/variant.model");
const inventory_model_1 = require("../inventory/inventory.model");
const collection_model_1 = require("../catalog/collection.model");
const product_image_model_1 = require("./product-image.model");
const product_collection_model_1 = require("../catalog/product-collection.model");
const branch_model_1 = require("../branch/branch.model");
const sequelize_1 = require("sequelize");
const db_1 = require("../../../database/db");
function isRequestBody(value) {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}
function parseNumber(value) {
    if (typeof value === "number") {
        return Number.isFinite(value) ? value : null;
    }
    if (typeof value === "string" && value.trim() !== "") {
        const parsed = Number(value);
        return Number.isFinite(parsed) ? parsed : null;
    }
    return null;
}
function hasOwn(body, key) {
    return Object.prototype.hasOwnProperty.call(body, key);
}
function paramId(req) {
    const raw = req.params.id;
    const value = Array.isArray(raw) ? raw[0] : raw;
    return Number(value);
}
class ProductController {
    async getBestSellers(_req, res) {
        try {
            const ranking = await db_1.sequelize.query(`SELECT sd.product_id AS product_id,
                SUM(sd.cantidad) AS sold_quantity
         FROM sale_details sd
         INNER JOIN sales s ON s.id = sd.sale_id
         WHERE sd.status = 'active'
           AND s.status = 'active'
           AND sd.cantidad > 0
         GROUP BY sd.product_id
         ORDER BY sold_quantity DESC, sd.product_id ASC
         LIMIT 6`, { type: sequelize_1.QueryTypes.SELECT });
            const ids = ranking
                .map((row) => Number(row.product_id))
                .filter((id) => Number.isInteger(id) && id > 0);
            if (ids.length === 0) {
                res.status(200).json({ products: [] });
                return;
            }
            const products = await product_model_1.Product.findAll({
                where: { id: ids, status: "active" },
                include: [
                    {
                        model: product_image_model_1.ProductImage,
                        as: "images",
                        attributes: [
                            "id",
                            "secure_url",
                            "alt_text",
                            "sort_order",
                            "is_primary",
                        ],
                        required: false,
                    },
                ],
            });
            const byId = new Map(products.map((product) => [product.id, product]));
            const ordered = ids
                .map((id) => byId.get(id))
                .filter((product) => product !== undefined);
            res.status(200).json({ products: ordered });
        }
        catch (error) {
            res
                .status(500)
                .json({
                error: "No fue posible obtener las prendas destacadas por ventas.",
            });
        }
    }
    async validateActiveRelation(field, value) {
        if (value === null) {
            return { valid: true, value: null };
        }
        const id = parseNumber(value);
        if (id === null || !Number.isInteger(id) || id < 1) {
            return {
                valid: false,
                message: `${field} debe ser un identificador entero positivo o null.`,
            };
        }
        const relation = field === "category_id"
            ? await category_model_1.Category.findOne({ where: { id, is_active: true } })
            : await supplier_model_1.Supplier.findOne({ where: { id, is_active: true } });
        if (!relation) {
            return {
                valid: false,
                message: `La ${field === "category_id" ? "categoría" : "proveedor"} indicada no existe o está inactiva.`,
            };
        }
        return { valid: true, value: id };
    }
    async getAll(req, res) {
        try {
            const products = await product_model_1.Product.findAll({
                where: { status: "active" },
                include: [
                    {
                        model: category_model_1.Category,
                        as: "category",
                        attributes: ["id", "name", "is_active"],
                        where: { is_active: true },
                        required: false,
                    },
                    {
                        model: collection_model_1.Collection,
                        as: "collections",
                        attributes: ["id", "nombre", "is_active"],
                        through: { attributes: [] },
                        required: false,
                    },
                    {
                        model: product_image_model_1.ProductImage,
                        as: "images",
                        attributes: [
                            "id",
                            "secure_url",
                            "alt_text",
                            "sort_order",
                            "is_primary",
                        ],
                        required: false,
                    },
                ],
            });
            res.status(200).json({ products });
        }
        catch (error) {
            res
                .status(500)
                .json({ error: "Error fetching products", detail: String(error) });
        }
    }
    async getOne(req, res) {
        try {
            const id = paramId(req);
            const product = await product_model_1.Product.findOne({
                where: { id, status: "active" },
                include: [
                    {
                        model: category_model_1.Category,
                        as: "category",
                        attributes: ["id", "name", "is_active"],
                        required: false,
                    },
                    {
                        model: collection_model_1.Collection,
                        as: "collections",
                        attributes: ["id", "nombre", "is_active"],
                        through: { attributes: [] },
                        required: false,
                    },
                    {
                        model: product_image_model_1.ProductImage,
                        as: "images",
                        attributes: [
                            "id",
                            "secure_url",
                            "alt_text",
                            "sort_order",
                            "is_primary",
                        ],
                        required: false,
                    },
                    {
                        model: variant_model_1.Variant,
                        as: "variants",
                        attributes: [
                            "id",
                            "nombre",
                            "descripcion",
                            "talla",
                            "color",
                            "sku",
                            "is_active",
                        ],
                        where: { is_active: true },
                        required: false,
                        include: [
                            {
                                model: inventory_model_1.Inventory,
                                as: "inventories",
                                attributes: ["stock", "is_active", "branchId"],
                                where: { is_active: true },
                                required: false,
                                include: [
                                    {
                                        model: branch_model_1.Branch,
                                        as: "branch",
                                        attributes: [],
                                        where: { is_active: true },
                                        required: true,
                                    },
                                ],
                            },
                        ],
                    },
                ],
            });
            if (!product) {
                res.status(404).json({ error: "Product not found" });
                return;
            }
            res.status(200).json({ product });
        }
        catch (error) {
            res
                .status(500)
                .json({ error: "Error fetching product", detail: String(error) });
        }
    }
    async create(req, res) {
        try {
            if (!isRequestBody(req.body)) {
                res
                    .status(400)
                    .json({ error: "El cuerpo de la solicitud debe ser un objeto." });
                return;
            }
            const body = req.body;
            if (typeof body.nombre !== "string" || body.nombre.trim() === "") {
                res
                    .status(400)
                    .json({ error: "El nombre del producto es obligatorio." });
                return;
            }
            const precio = parseNumber(body.precio);
            if (precio === null || precio <= 0) {
                res
                    .status(400)
                    .json({
                    error: "El precio debe ser un número válido mayor que cero.",
                });
                return;
            }
            const stock = hasOwn(body, "stock") ? parseNumber(body.stock) : 0;
            if (stock === null || !Number.isInteger(stock) || stock < 0) {
                res
                    .status(400)
                    .json({
                    error: "El stock debe ser un número entero mayor o igual a cero.",
                });
                return;
            }
            const descripcion = body.descripcion ?? null;
            if (descripcion !== null && typeof descripcion !== "string") {
                res
                    .status(400)
                    .json({ error: "La descripción debe ser texto o null." });
                return;
            }
            const category = await this.validateActiveRelation("category_id", body.category_id ?? null);
            if (!category.valid) {
                res.status(400).json({ error: category.message });
                return;
            }
            const supplier = await this.validateActiveRelation("supplier_id", body.supplier_id ?? null);
            if (!supplier.valid) {
                res.status(400).json({ error: supplier.message });
                return;
            }
            const commercialGender = body.commercial_gender === undefined ? null : body.commercial_gender;
            if (commercialGender !== null &&
                commercialGender !== "hombre" &&
                commercialGender !== "mujer" &&
                commercialGender !== "unisex") {
                res.status(400).json({ error: "commercial_gender no es válido." });
                return;
            }
            const isFeatured = body.is_featured === undefined ? false : body.is_featured;
            if (typeof isFeatured !== "boolean") {
                res.status(400).json({ error: "is_featured debe ser booleano." });
                return;
            }
            const product = await product_model_1.Product.create({
                nombre: body.nombre.trim(),
                descripcion,
                precio,
                stock,
                category_id: category.value,
                supplier_id: supplier.value,
                status: "active",
                commercial_gender: commercialGender,
                is_featured: isFeatured,
            });
            if (Array.isArray(body.collection_ids)) {
                const collectionIds = body.collection_ids
                    .map((value) => parseNumber(value))
                    .filter((value) => value !== null);
                const collections = await collection_model_1.Collection.findAll({
                    where: { id: collectionIds, is_active: true },
                });
                await product_collection_model_1.ProductCollection.bulkCreate(collections.map((collection) => ({
                    product_id: product.id,
                    collection_id: collection.id,
                })), { ignoreDuplicates: true });
            }
            res.status(201).json({ product });
        }
        catch (error) {
            res
                .status(500)
                .json({ error: "Error creating product", detail: String(error) });
        }
    }
    async update(req, res) {
        try {
            const id = paramId(req);
            const product = await product_model_1.Product.findByPk(id);
            if (!product) {
                res.status(404).json({ error: "Product not found" });
                return;
            }
            if (!isRequestBody(req.body)) {
                res
                    .status(400)
                    .json({ error: "El cuerpo de la solicitud debe ser un objeto." });
                return;
            }
            const body = req.body;
            const updates = {};
            if (hasOwn(body, "nombre")) {
                if (typeof body.nombre !== "string" || body.nombre.trim() === "") {
                    res
                        .status(400)
                        .json({ error: "El nombre del producto no puede estar vacío." });
                    return;
                }
                updates.nombre = body.nombre.trim();
            }
            if (hasOwn(body, "precio")) {
                const precio = parseNumber(body.precio);
                if (precio === null || precio <= 0) {
                    res
                        .status(400)
                        .json({
                        error: "El precio debe ser un número válido mayor que cero.",
                    });
                    return;
                }
                updates.precio = precio;
            }
            if (hasOwn(body, "stock")) {
                const stock = parseNumber(body.stock);
                if (stock === null || !Number.isInteger(stock) || stock < 0) {
                    res
                        .status(400)
                        .json({
                        error: "El stock debe ser un número entero mayor o igual a cero.",
                    });
                    return;
                }
                updates.stock = stock;
            }
            if (hasOwn(body, "descripcion")) {
                if (body.descripcion !== null && typeof body.descripcion !== "string") {
                    res
                        .status(400)
                        .json({ error: "La descripción debe ser texto o null." });
                    return;
                }
                updates.descripcion = body.descripcion;
            }
            if (hasOwn(body, "category_id")) {
                const category = await this.validateActiveRelation("category_id", body.category_id);
                if (!category.valid) {
                    res.status(400).json({ error: category.message });
                    return;
                }
                updates.category_id = category.value;
            }
            if (hasOwn(body, "supplier_id")) {
                const supplier = await this.validateActiveRelation("supplier_id", body.supplier_id);
                if (!supplier.valid) {
                    res.status(400).json({ error: supplier.message });
                    return;
                }
                updates.supplier_id = supplier.value;
            }
            if (hasOwn(body, "commercial_gender")) {
                if (body.commercial_gender !== null &&
                    body.commercial_gender !== "hombre" &&
                    body.commercial_gender !== "mujer" &&
                    body.commercial_gender !== "unisex") {
                    res.status(400).json({ error: "commercial_gender no es válido." });
                    return;
                }
                updates.commercial_gender = body.commercial_gender;
            }
            if (hasOwn(body, "is_featured")) {
                if (typeof body.is_featured !== "boolean") {
                    res.status(400).json({ error: "is_featured debe ser booleano." });
                    return;
                }
                updates.is_featured = body.is_featured;
            }
            await product.update(updates);
            if (Array.isArray(body.collection_ids)) {
                await product_collection_model_1.ProductCollection.destroy({ where: { product_id: id } });
                const collectionIds = body.collection_ids
                    .map((value) => parseNumber(value))
                    .filter((value) => value !== null);
                const collections = await collection_model_1.Collection.findAll({
                    where: { id: collectionIds, is_active: true },
                });
                await product_collection_model_1.ProductCollection.bulkCreate(collections.map((collection) => ({
                    product_id: id,
                    collection_id: collection.id,
                })), { ignoreDuplicates: true });
            }
            res
                .status(200)
                .json({ message: "Product updated successfully", product });
        }
        catch (error) {
            res
                .status(500)
                .json({ error: "Error updating product", detail: String(error) });
        }
    }
    async deleteLogical(req, res) {
        try {
            const id = paramId(req);
            const product = await product_model_1.Product.findByPk(id);
            if (!product) {
                res.status(404).json({ error: "Product not found" });
                return;
            }
            await product.update({ status: "inactive" });
            res.status(200).json({ message: "Product deactivated", product });
        }
        catch (error) {
            res
                .status(500)
                .json({ error: "Error deactivating product", detail: String(error) });
        }
    }
}
exports.ProductController = ProductController;
//# sourceMappingURL=product.controller.js.map