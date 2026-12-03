"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ALLOWED_IMAGE_TYPES = exports.MAX_PRODUCT_IMAGES = exports.MAX_IMAGE_BYTES = void 0;
exports.positiveId = positiveId;
exports.validateAltText = validateAltText;
exports.validateMulterRequest = validateMulterRequest;
exports.MAX_IMAGE_BYTES = 5 * 1024 * 1024;
exports.MAX_PRODUCT_IMAGES = 8;
exports.ALLOWED_IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
function positiveId(value) {
    if (Array.isArray(value))
        value = value[0];
    const id = Number(value);
    return Number.isInteger(id) && id > 0 ? id : null;
}
function validateAltText(value) {
    if (value === undefined || value === null || value === "") {
        return null;
    }
    if (typeof value !== "string") {
        throw new Error("El texto alternativo debe ser texto.");
    }
    const normalized = value.trim();
    if (normalized.length > 255) {
        throw new Error("El texto alternativo supera los 255 caracteres.");
    }
    return normalized || null;
}
function validateMulterRequest(req) {
    if (req.file)
        return;
    throw new Error("Debes seleccionar una imagen.");
}
//# sourceMappingURL=product-image.validation.js.map