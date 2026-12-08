import { describe, expect, it } from "vitest";
import {
  detectProductImageMimeType,
  PRODUCT_IMAGE_MAX_BYTES,
  PRODUCT_MAX_IMAGES,
} from "../../src/modules/catalog/product-image-validation";

describe("product image validation", () => {
  it("recognizes PNG, JPEG, and WebP file signatures", () => {
    expect(detectProductImageMimeType(Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).toBe("image/png");
    expect(detectProductImageMimeType(Uint8Array.from([0xff, 0xd8, 0xff, 0x00]))).toBe("image/jpeg");
    expect(detectProductImageMimeType(Uint8Array.from([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]))).toBe("image/webp");
  });

  it("rejects SVG, GIF, and unrecognized signatures", () => {
    expect(detectProductImageMimeType(new TextEncoder().encode("<svg onload=alert(1) />"))).toBeNull();
    expect(detectProductImageMimeType(new Uint8Array([0x47, 0x49, 0x46, 0x38]))).toBeNull();
    expect(detectProductImageMimeType(new Uint8Array([1, 2, 3]))).toBeNull();
  });

  it("uses the bounded product image limits documented for Update 2.2", () => {
    expect(PRODUCT_IMAGE_MAX_BYTES).toBe(3 * 1024 * 1024);
    expect(PRODUCT_MAX_IMAGES).toBe(5);
  });
});
