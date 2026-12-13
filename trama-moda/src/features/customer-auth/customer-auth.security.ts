import { createHmac, randomInt, timingSafeEqual } from "node:crypto";
import { AppError } from "../../shared/errors/app-error";

function secret(): string {
  const jwtSecret = process.env.JWT_SECRET;
  if (!jwtSecret || jwtSecret.length < 32) {
    throw new AppError(503, "Customer authentication is not configured");
  }
  return createHmac("sha256", jwtSecret).update("tramamoda/customer-auth/v1").digest("hex");
}

export function normalizeEmail(value: unknown): string {
  if (typeof value !== "string") throw new AppError(400, "Ingresa un correo válido.");
  const email = value.trim().toLowerCase();
  if (email.length > 150 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new AppError(400, "Ingresa un correo válido.");
  }
  return email;
}

export function makeOtp(): string {
  return randomInt(0, 1_000_000).toString().padStart(6, "0");
}

export function otpDigest(accountId: number, purpose: string, code: string): string {
  return createHmac("sha256", secret())
    .update(`${accountId}:${purpose}:${code}`)
    .digest("hex");
}

export function keyedDigest(scope: string, value: string): string {
  return createHmac("sha256", secret()).update(`${scope}:${value}`).digest("hex");
}

export function matchesDigest(actual: string, expected: string): boolean {
  const actualBytes = Buffer.from(actual, "hex");
  const expectedBytes = Buffer.from(expected, "hex");
  return (
    actualBytes.length === expectedBytes.length &&
    actualBytes.length > 0 &&
    timingSafeEqual(actualBytes, expectedBytes)
  );
}

export function otpExpirationMinutes(): number {
  const value = Number(process.env.OTP_EXPIRATION_MINUTES ?? 10);
  if (!Number.isInteger(value) || value < 1 || value > 30) {
    throw new AppError(503, "OTP expiration is not configured correctly");
  }
  return value;
}
