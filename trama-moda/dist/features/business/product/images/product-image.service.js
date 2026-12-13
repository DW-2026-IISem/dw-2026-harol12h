"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ProductImageService = void 0;
const sequelize_1 = require("sequelize");
const db_1 = require("../../../../database/db");
const product_model_1 = require("../product.model");
const product_image_model_1 = require("../product-image.model");
const cloudinary_service_1 = require("./cloudinary.service");
const product_image_validation_1 = require("./product-image.validation");
class ProductImageService {
    constructor() {
        this.cloudinary = new cloudinary_service_1.CloudinaryService();
    }
    isCloudinaryConfigured() {
        return this.cloudinary.getConfigStatus().configured;
    }
    async listPublic(productId) {
        const product = await product_model_1.Product.findOne({
            where: { id: productId, status: "active" },
        });
        if (!product)
            return [];
        return product_image_model_1.ProductImage.findAll({
            where: { product_id: productId },
            order: [
                ["is_primary", "DESC"],
                ["sort_order", "ASC"],
                ["id", "ASC"],
            ],
        });
    }
    async listAdmin(productId) {
        return product_image_model_1.ProductImage.findAll({
            where: { product_id: productId },
            order: [
                ["is_primary", "DESC"],
                ["sort_order", "ASC"],
                ["id", "ASC"],
            ],
        });
    }
    async assertProduct(productId) {
        const product = await product_model_1.Product.findByPk(productId);
        if (!product)
            throw new Error("PRODUCT_NOT_FOUND");
        return product;
    }
    async count(productId) {
        return product_image_model_1.ProductImage.count({ where: { product_id: productId } });
    }
    async create(productId, buffer, altText) {
        await this.assertProduct(productId);
        const count = await product_image_model_1.ProductImage.count({
            where: { product_id: productId },
        });
        if (count >= product_image_validation_1.MAX_PRODUCT_IMAGES)
            throw new Error("IMAGE_LIMIT_REACHED");
        const uploaded = await this.cloudinary.uploadBuffer(buffer);
        if (!uploaded.secure_url?.startsWith("https://") || !uploaded.public_id) {
            if (uploaded.public_id) {
                await this.cloudinary.destroy(uploaded.public_id).catch(() => {
                    console.error("[product-image] Cloudinary compensation failed", {
                        phase: "cloudinary-compensation",
                        errorName: "CleanupError",
                    });
                });
            }
            throw new Error("CLOUDINARY_UNAVAILABLE");
        }
        try {
            const isPrimary = count === 0;
            return await product_image_model_1.ProductImage.create({
                product_id: productId,
                cloudinary_public_id: uploaded.public_id,
                secure_url: uploaded.secure_url,
                alt_text: altText,
                sort_order: count,
                is_primary: isPrimary,
            });
        }
        catch (error) {
            console.error("[product-image] database persistence failed", {
                phase: "mysql-persist",
                errorName: error instanceof Error ? error.name : "UnknownError",
            });
            await this.cloudinary
                .destroy(uploaded.public_id)
                .catch((cleanupError) => {
                console.error("[product-image] Cloudinary compensation failed", {
                    phase: "cloudinary-compensation",
                    errorName: cleanupError instanceof Error
                        ? cleanupError.name
                        : "UnknownError",
                });
            });
            throw error;
        }
    }
    async setPrimary(productId, imageId) {
        return db_1.sequelize.transaction(async (transaction) => {
            const image = await product_image_model_1.ProductImage.findOne({
                where: { id: imageId, product_id: productId },
                transaction,
                lock: transaction.LOCK.UPDATE,
            });
            if (!image)
                throw new Error("IMAGE_NOT_FOUND");
            await product_image_model_1.ProductImage.update({ is_primary: false }, {
                where: { product_id: productId, id: { [sequelize_1.Op.ne]: imageId } },
                transaction,
            });
            await image.update({ is_primary: true }, { transaction });
            return this.listAdmin(productId);
        });
    }
    async updateOrder(productId, order) {
        if (!order.length)
            throw new Error("INVALID_IMAGE_ORDER");
        if (new Set(order).size !== order.length)
            throw new Error("INVALID_IMAGE_ORDER");
        return db_1.sequelize.transaction(async (transaction) => {
            const images = await product_image_model_1.ProductImage.findAll({
                where: { product_id: productId },
                transaction,
                lock: transaction.LOCK.UPDATE,
            });
            const ids = new Set(images.map((image) => image.id));
            if (order.length !== ids.size || order.some((id) => !ids.has(id))) {
                throw new Error("INVALID_IMAGE_ORDER");
            }
            for (let index = 0; index < order.length; index++) {
                await product_image_model_1.ProductImage.update({ sort_order: index }, { where: { id: order[index], product_id: productId }, transaction });
            }
            return this.listAdmin(productId);
        });
    }
    async updateAltText(productId, imageId, altText) {
        const image = await product_image_model_1.ProductImage.findOne({
            where: { id: imageId, product_id: productId },
        });
        if (!image)
            throw new Error("IMAGE_NOT_FOUND");
        await image.update({ alt_text: altText });
        return image;
    }
    async remove(productId, imageId) {
        const image = await product_image_model_1.ProductImage.findOne({
            where: { id: imageId, product_id: productId },
        });
        if (!image)
            throw new Error("IMAGE_NOT_FOUND");
        await db_1.sequelize.transaction(async (transaction) => {
            await image.destroy({ transaction });
            if (image.is_primary) {
                const replacement = await product_image_model_1.ProductImage.findOne({
                    where: { product_id: productId },
                    order: [
                        ["sort_order", "ASC"],
                        ["id", "ASC"],
                    ],
                    transaction,
                    lock: transaction.LOCK.UPDATE,
                });
                if (replacement)
                    await replacement.update({ is_primary: true }, { transaction });
            }
            await this.cloudinary.destroy(image.cloudinary_public_id);
        });
    }
}
exports.ProductImageService = ProductImageService;
//# sourceMappingURL=product-image.service.js.map