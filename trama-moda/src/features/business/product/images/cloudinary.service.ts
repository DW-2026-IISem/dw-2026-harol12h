import { v2 as cloudinary, UploadApiResponse } from "cloudinary";

export interface CloudinaryConfigStatus {
  configured: boolean;
  missing: string[];
}

export class CloudinaryService {
  getConfigStatus(): CloudinaryConfigStatus {
    const required = [
      "CLOUDINARY_CLOUD_NAME",
      "CLOUDINARY_API_KEY",
      "CLOUDINARY_API_SECRET",
    ] as const;
    const missing = required.filter((name) => !process.env[name]?.trim());
    return { configured: missing.length === 0, missing };
  }

  configure(): void {
    const status = this.getConfigStatus();
    if (!status.configured) {
      throw new Error("CLOUDINARY_NOT_CONFIGURED");
    }
    cloudinary.config({
      cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
      api_key: process.env.CLOUDINARY_API_KEY,
      api_secret: process.env.CLOUDINARY_API_SECRET,
      secure: true,
    });
  }

  uploadBuffer(buffer: Buffer): Promise<UploadApiResponse> {
    this.configure();
    return new Promise((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream(
        {
          folder: "tramamoda/products",
          resource_type: "image",
          overwrite: false,
        },
        (error, result) => {
          if (error || !result) {
            const providerCode =
              error && typeof error === "object" && "http_code" in error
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
        },
      );
      stream.end(buffer);
    });
  }

  async destroy(publicId: string): Promise<void> {
    this.configure();
    try {
      await cloudinary.uploader.destroy(publicId, {
        resource_type: "image",
        invalidate: true,
      });
    } catch (error) {
      const providerCode =
        error && typeof error === "object" && "http_code" in error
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
