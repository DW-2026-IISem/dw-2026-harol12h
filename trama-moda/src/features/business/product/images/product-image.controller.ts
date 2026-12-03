import type { NextFunction, Request, Response } from "express";
import multer from "multer";
import { ProductImageService } from "./product-image.service";
import {
  ALLOWED_IMAGE_TYPES,
  MAX_IMAGE_BYTES,
  MAX_PRODUCT_IMAGES,
  hasSupportedImageSignature,
  isImageSizeAllowed,
  positiveId,
  validateAltText,
  validateMulterRequest,
} from "./product-image.validation";

export const productImageUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_IMAGE_BYTES,
    files: 1,
    fields: 10,
  },
  fileFilter: (_req, file, callback) => {
    if (!ALLOWED_IMAGE_TYPES.has(file.mimetype)) {
      callback(new Error("INVALID_IMAGE_TYPE"));
      return;
    }
    callback(null, true);
  },
});

export class ProductImageController {
  private readonly service = new ProductImageService();

  public async listPublic(req: Request, res: Response): Promise<void> {
    const productId = positiveId(req.params.id);
    if (!productId) {
      res.status(400).json({ error: "Identificador de producto inválido." });
      return;
    }
    res.status(200).json({ images: await this.service.listPublic(productId) });
  }

  public async listAdmin(req: Request, res: Response): Promise<void> {
    const productId = positiveId(req.params.id);
    if (!productId) {
      res.status(400).json({ error: "Identificador de producto inválido." });
      return;
    }
    res.status(200).json({ images: await this.service.listAdmin(productId) });
  }

  public async create(req: Request, res: Response): Promise<void> {
    try {
      const productId = positiveId(req.params.id);
      if (!productId) {
        res.status(400).json({ error: "Identificador de producto inválido." });
        return;
      }
      validateMulterRequest(req);
      await this.service.assertProduct(productId);
      if (!this.service.isCloudinaryConfigured()) {
        res
          .status(503)
          .json({ error: "El módulo de imágenes no está configurado." });
        return;
      }

      const file = req.file!;
      if (file.size === 0) {
        res.status(400).json({ error: "El archivo de imagen está vacío." });
        return;
      }
      if (!isImageSizeAllowed(file.size)) {
        res
          .status(413)
          .json({ error: "La imagen supera el tamaño máximo de 20 MB." });
        return;
      }
      if (!hasSupportedImageSignature(file.buffer)) {
        res.status(415).json({ error: "Formato de imagen no permitido." });
        return;
      }

      const count = await this.service.count(productId);
      if (count >= MAX_PRODUCT_IMAGES) {
        res
          .status(409)
          .json({ error: "El producto alcanzó el máximo de 8 imágenes." });
        return;
      }

      const altText = validateAltText(req.body?.alt_text);
      const image = await this.service.create(productId, file.buffer, altText);
      res.status(201).json({ image });
    } catch (error) {
      this.handleError(res, error);
    }
  }

  public async setPrimary(req: Request, res: Response): Promise<void> {
    try {
      const productId = positiveId(req.params.id);
      const imageId = positiveId(req.params.imageId);
      if (!productId || !imageId) {
        res.status(400).json({ error: "Identificador inválido." });
        return;
      }
      const images = await this.service.setPrimary(productId, imageId);
      res.status(200).json({ images });
    } catch (error) {
      this.handleError(res, error);
    }
  }

  public async updateOrder(req: Request, res: Response): Promise<void> {
    try {
      const productId = positiveId(req.params.id);
      if (!productId || !Array.isArray(req.body?.order)) {
        res
          .status(400)
          .json({ error: "Se requiere un orden válido de imágenes." });
        return;
      }
      const order = req.body.order.map(Number);
      if (order.some((id: number) => !Number.isInteger(id) || id < 1)) {
        res
          .status(400)
          .json({ error: "El orden contiene identificadores inválidos." });
        return;
      }
      const images = await this.service.updateOrder(productId, order);
      res.status(200).json({ images });
    } catch (error) {
      this.handleError(res, error);
    }
  }

  public async updateAltText(req: Request, res: Response): Promise<void> {
    try {
      const productId = positiveId(req.params.id);
      const imageId = positiveId(req.params.imageId);
      if (!productId || !imageId) {
        res.status(400).json({ error: "Identificador inválido." });
        return;
      }
      const altText = validateAltText(req.body?.alt_text);
      const image = await this.service.updateAltText(
        productId,
        imageId,
        altText,
      );
      res.status(200).json({ image });
    } catch (error) {
      this.handleError(res, error);
    }
  }

  public async remove(req: Request, res: Response): Promise<void> {
    try {
      const productId = positiveId(req.params.id);
      const imageId = positiveId(req.params.imageId);
      if (!productId || !imageId) {
        res.status(400).json({ error: "Identificador inválido." });
        return;
      }
      await this.service.remove(productId, imageId);
      res.status(204).send();
    } catch (error) {
      this.handleError(res, error);
    }
  }

  private handleError(res: Response, error: unknown): void {
    const message = error instanceof Error ? error.message : "";
    if (message === "INVALID_ALT_TEXT" || message === "INVALID_IMAGE_REQUEST") {
      res.status(400).json({ error: "Los datos de la imagen no son válidos." });
      return;
    }
    if (message === "PRODUCT_NOT_FOUND") {
      res.status(404).json({ error: "Producto no encontrado." });
    } else if (message === "IMAGE_NOT_FOUND") {
      res
        .status(404)
        .json({ error: "Imagen no encontrada para este producto." });
    } else if (message === "IMAGE_LIMIT_REACHED") {
      res
        .status(409)
        .json({ error: "El producto alcanzó el máximo de 8 imágenes." });
    } else if (message === "INVALID_IMAGE_ORDER") {
      res
        .status(400)
        .json({
          error:
            "El orden solicitado no corresponde a las imágenes del producto.",
        });
    } else if (message === "INVALID_IMAGE_TYPE") {
      res.status(415).json({ error: "Formato de imagen no permitido." });
    } else if (
      message === "CLOUDINARY_NOT_CONFIGURED" ||
      message === "CLOUDINARY_UNAVAILABLE"
    ) {
      res.status(503).json({
        error:
          message === "CLOUDINARY_NOT_CONFIGURED"
            ? "El módulo de imágenes no está configurado."
            : "El servicio de imágenes no está disponible temporalmente.",
      });
    } else {
      const errorName = error instanceof Error ? error.name : "UnknownError";
      console.error("[product-image] request failed", {
        phase: "controller",
        errorName,
      });
      res.status(500).json({ error: "No fue posible procesar la imagen." });
    }
  }
}
