import assert from "node:assert/strict";
import test from "node:test";
import {
  hasSupportedImageSignature,
  isImageSizeAllowed,
  MAX_IMAGE_BYTES,
} from "./product-image.validation";

test("accepts images at the 20 MB boundary and rejects larger files", () => {
  assert.equal(MAX_IMAGE_BYTES, 20 * 1024 * 1024);
  assert.equal(isImageSizeAllowed(MAX_IMAGE_BYTES), true);
  assert.equal(isImageSizeAllowed(MAX_IMAGE_BYTES + 1), false);
  assert.equal(isImageSizeAllowed(-1), false);
});

test("validates JPEG, PNG, and WebP signatures rather than filenames", () => {
  assert.equal(
    hasSupportedImageSignature(Buffer.from([0xff, 0xd8, 0xff, 0x00])),
    true,
  );
  assert.equal(
    hasSupportedImageSignature(
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    ),
    true,
  );
  assert.equal(
    hasSupportedImageSignature(Buffer.from("RIFFxxxxWEBP", "ascii")),
    true,
  );
  assert.equal(hasSupportedImageSignature(Buffer.from("<svg></svg>")), false);
});
