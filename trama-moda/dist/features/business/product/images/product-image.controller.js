"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.ProductImageController = exports.productImageUpload = void 0;
const multer_1 = __importDefault(require("multer"));
const product_image_service_1 = require("./product-image.service");
const product_image_validation_1 = require("./product-image.validation");
exports.productImageUpload = (0, multer_1.default)({
    storage: multer_1.default.memoryStorage(),
    limits: {
        fileSize: product_image_validation_1.MAX_IMAGE_BYTES,
        files: 1,
        fields: 10,
    },
    fileFilter: (_req, file, callback) => {
        if (!product_image_validation_1.ALLOWED_IMAGE_TYPES.has(file.mimetype)) {
            callback(new Error("INVALID_IMAGE_TYPE"));
            return;
        }
        callback(null, true);
    },
});
class ProductImageController {
    constructor() {
        this.service = new product_image_service_1.ProductImageService();
    }
    async listPublic(req, res) {
        const productId = (0, product_image_validation_1.positiveId)(req.params.id);
        if (!productId) {
            res.status(400).json({ error: "Identificador de producto inválido." });
            return;
        }
        res.status(200).json({ images: await this.service.listPublic(productId) });
    }
    async listAdmin(req, res) {
        const productId = (0, product_image_validation_1.positiveId)(req.params.id);
        if (!productId) {
            res.status(400).json({ error: "Identificador de producto inválido." });
            return;
        }
        res.status(200).json({ images: await this.service.listAdmin(productId) });
    }
    async create(req, res) {
        try {
            const productId = (0, product_image_validation_1.positiveId)(req.params.id);
            if (!productId) {
                res.status(400).json({ error: "Identificador de producto inválido." });
                return;
            }
            (0, product_image_validation_1.validateMulterRequest)(req);
            await this.service.assertProduct(productId);
            if (!this.service.isCloudinaryConfigured()) {
                res
                    .status(503)
                    .json({ error: "El módulo de imágenes no está configurado." });
                return;
            }
            const file = req.file;
            if (file.size === 0) {
                res.status(400).json({ error: "El archivo de imagen está vacío." });
                return;
            }
            if (!(0, product_image_validation_1.isImageSizeAllowed)(file.size)) {
                res
                    .status(413)
                    .json({ error: "La imagen supera el tamaño máximo de 20 MB." });
                return;
            }
            if (!(0, product_image_validation_1.hasSupportedImageSignature)(file.buffer)) {
                res.status(415).json({ error: "Formato de imagen no permitido." });
                return;
            }
            const count = await this.service.count(productId);
            if (count >= product_image_validation_1.MAX_PRODUCT_IMAGES) {
                res
                    .status(409)
                    .json({ error: "El producto alcanzó el máximo de 8 imágenes." });
                return;
            }
            const altText = (0, product_image_validation_1.validateAltText)(req.body?.alt_text);
            const image = await this.service.create(productId, file.buffer, altText);
            res.status(201).json({ image });
        }
        catch (error) {
            this.handleError(res, error);
        }
    }
    async setPrimary(req, res) {
        try {
            const productId = (0, product_image_validation_1.positiveId)(req.params.id);
            const imageId = (0, product_image_validation_1.positiveId)(req.params.imageId);
            if (!productId || !imageId) {
                res.status(400).json({ error: "Identificador inválido." });
                return;
            }
            const images = await this.service.setPrimary(productId, imageId);
            res.status(200).json({ images });
        }
        catch (error) {
            this.handleError(res, error);
        }
    }
    async updateOrder(req, res) {
        try {
            const productId = (0, product_image_validation_1.positiveId)(req.params.id);
            if (!productId || !Array.isArray(req.body?.order)) {
                res
                    .status(400)
                    .json({ error: "Se requiere un orden válido de imágenes." });
                return;
            }
            const order = req.body.order.map(Number);
            if (order.some((id) => !Number.isInteger(id) || id < 1)) {
                res
                    .status(400)
                    .json({ error: "El orden contiene identificadores inválidos." });
                return;
            }
            const images = await this.service.updateOrder(productId, order);
            res.status(200).json({ images });
        }
        catch (error) {
            this.handleError(res, error);
        }
    }
    async updateAltText(req, res) {
        try {
            const productId = (0, product_image_validation_1.positiveId)(req.params.id);
            const imageId = (0, product_image_validation_1.positiveId)(req.params.imageId);
            if (!productId || !imageId) {
                res.status(400).json({ error: "Identificador inválido." });
                return;
            }
            const altText = (0, product_image_validation_1.validateAltText)(req.body?.alt_text);
            const image = await this.service.updateAltText(productId, imageId, altText);
            res.status(200).json({ image });
        }
        catch (error) {
            this.handleError(res, error);
        }
    }
    async remove(req, res) {
        try {
            const productId = (0, product_image_validation_1.positiveId)(req.params.id);
            const imageId = (0, product_image_validation_1.positiveId)(req.params.imageId);
            if (!productId || !imageId) {
                res.status(400).json({ error: "Identificador inválido." });
                return;
            }
            await this.service.remove(productId, imageId);
            res.status(204).send();
        }
        catch (error) {
            this.handleError(res, error);
        }
    }
    handleError(res, error) {
        const message = error instanceof Error ? error.message : "";
        if (message === "INVALID_ALT_TEXT" || message === "INVALID_IMAGE_REQUEST") {
            res.status(400).json({ error: "Los datos de la imagen no son válidos." });
            return;
        }
        if (message === "PRODUCT_NOT_FOUND") {
            res.status(404).json({ error: "Producto no encontrado." });
        }
        else if (message === "IMAGE_NOT_FOUND") {
            res
                .status(404)
                .json({ error: "Imagen no encontrada para este producto." });
        }
        else if (message === "IMAGE_LIMIT_REACHED") {
            res
                .status(409)
                .json({ error: "El producto alcanzó el máximo de 8 imágenes." });
        }
        else if (message === "INVALID_IMAGE_ORDER") {
            res
                .status(400)
                .json({
                error: "El orden solicitado no corresponde a las imágenes del producto.",
            });
        }
        else if (message === "INVALID_IMAGE_TYPE") {
            res.status(415).json({ error: "Formato de imagen no permitido." });
        }
        else if (message === "CLOUDINARY_NOT_CONFIGURED" ||
            message === "CLOUDINARY_UNAVAILABLE") {
            res.status(503).json({
                error: message === "CLOUDINARY_NOT_CONFIGURED"
                    ? "El módulo de imágenes no está configurado."
                    : "El servicio de imágenes no está disponible temporalmente.",
            });
        }
        else {
            const errorName = error instanceof Error ? error.name : "UnknownError";
            console.error("[product-image] request failed", {
                phase: "controller",
                errorName,
            });
            res.status(500).json({ error: "No fue posible procesar la imagen." });
        }
    }
}
exports.ProductImageController = ProductImageController;
//# sourceMappingURL=product-image.controller.js.map