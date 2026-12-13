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
            throw new Error("CLOUDINARY_NOT_CONFIGURED");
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
                    const providerCode = error && typeof error === "object" && "http_code" in error
                        ? error.http_code
                        : undefined;
                    console.error("[product-image] Cloudinary upload failed", {
                        phase: "cloudinary-upload",
                        providerCode,
                    });
                    reject(new Error("CLOUDINARY_UNAVAILABLE"));
                    return;
                }
                resolve(result);
            });
            stream.end(buffer);
        });
    }
    async destroy(publicId) {
        this.configure();
        try {
            await cloudinary_1.v2.uploader.destroy(publicId, {
                resource_type: "image",
                invalidate: true,
            });
        }
        catch (error) {
            const providerCode = error && typeof error === "object" && "http_code" in error
                ? error.http_code
                : undefined;
            console.error("[product-image] Cloudinary delete failed", {
                phase: "cloudinary-delete",
                providerCode,
            });
            throw new Error("CLOUDINARY_UNAVAILABLE");
        }
    }
}
exports.CloudinaryService = CloudinaryService;
//# sourceMappingURL=cloudinary.service.js.map