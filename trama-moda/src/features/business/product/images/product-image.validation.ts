import type { Request } from "express";

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const MAX_PRODUCT_IMAGES = 8;
export const ALLOWED_IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

export function positiveId(value: string | string[] | undefined): number | null {
  if (Array.isArray(value)) value = value[0];
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : null;
}

export function validateAltText(value: unknown): string | null {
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

export function validateMulterRequest(req: Request): void {
  if (req.file) return;
  throw new Error("Debes seleccionar una imagen.");
}
