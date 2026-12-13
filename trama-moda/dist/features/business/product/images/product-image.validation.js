"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ALLOWED_IMAGE_TYPES = exports.MAX_PRODUCT_IMAGES = exports.MAX_IMAGE_BYTES = void 0;
exports.isImageSizeAllowed = isImageSizeAllowed;
exports.hasSupportedImageSignature = hasSupportedImageSignature;
exports.positiveId = positiveId;
exports.validateAltText = validateAltText;
exports.validateMulterRequest = validateMulterRequest;
exports.MAX_IMAGE_BYTES = 20 * 1024 * 1024;
exports.MAX_PRODUCT_IMAGES = 8;
exports.ALLOWED_IMAGE_TYPES = new Set([
    "image/jpeg",
    "image/png",
    "image/webp",
]);
function isImageSizeAllowed(size) {
    return Number.isInteger(size) && size >= 0 && size <= exports.MAX_IMAGE_BYTES;
}
function hasSupportedImageSignature(buffer) {
    const magic = buffer.subarray(0, 12);
    const isJpeg = magic[0] === 0xff && magic[1] === 0xd8 && magic[2] === 0xff;
    const isPng = magic.length >= 8 &&
        magic[0] === 0x89 &&
        magic[1] === 0x50 &&
        magic[2] === 0x4e &&
        magic[3] === 0x47 &&
        magic[4] === 0x0d &&
        magic[5] === 0x0a &&
        magic[6] === 0x1a &&
        magic[7] === 0x0a;
    const isWebp = magic.length >= 12 &&
        magic.subarray(0, 4).toString("ascii") === "RIFF" &&
        magic.subarray(8, 12).toString("ascii") === "WEBP";
    return isJpeg || isPng || isWebp;
}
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
        throw new Error("INVALID_ALT_TEXT");
    }
    const normalized = value.trim();
    if (normalized.length > 255) {
        throw new Error("INVALID_ALT_TEXT");
    }
    return normalized || null;
}
function validateMulterRequest(req) {
    if (req.file)
        return;
    throw new Error("INVALID_IMAGE_REQUEST");
}
//# sourceMappingURL=product-image.validation.js.map