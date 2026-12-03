"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.CloudinaryService = void 0;
const cloudinary_1 = require("cloudinary");
class CloudinaryService {
    getConfigStatus() {
        const required = [
            "CLOUDINARY_CLOUD_NAME",
            "CLOUDINARY_API_KEY",
            "CLOUDINARY_API_SECRET",
        ];
        const missing = required.filter((name) => !process.env[name]?.trim());
        return { configured: missing.length === 0, missing };
    }
    configure() {
        const status = this.getConfigStatus();
        if (!status.configured) {
            throw new Error("Cloudinary no está configurado.");
        }
        cloudinary_1.v2.config({
            cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
            api_key: process.env.CLOUDINARY_API_KEY,
            api_secret: process.env.CLOUDINARY_API_SECRET,
            secure: true,
        });
    }
    uploadBuffer(buffer) {
        this.configure();
        return new Promise((resolve, reject) => {
            const stream = cloudinary_1.v2.uploader.upload_stream({
                folder: "tramamoda/products",
                resource_type: "image",
                overwrite: false,
            }, (error, result) => {
                if (error || !result) {
                    reject(error ?? new Error("Cloudinary no devolvió un resultado."));
                    return;
                }
                resolve(result);
            });
            stream.end(buffer);
        });
    }
    async destroy(publicId) {
        this.configure();
        await cloudinary_1.v2.uploader.destroy(publicId, { resource_type: "image", invalidate: true });
    }
}
exports.CloudinaryService = CloudinaryService;
//# sourceMappingURL=cloudinary.service.js.map