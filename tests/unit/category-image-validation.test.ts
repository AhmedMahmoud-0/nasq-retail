import { describe, expect, it } from "vitest";
import { CATEGORY_IMAGE_MAX_BYTES, detectCategoryImageMimeType } from "../../src/modules/catalog/image-validation";

describe("category image validation", () => {
  it("recognizes PNG, JPEG, and WebP from their file signatures", () => {
    expect(detectCategoryImageMimeType(Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])))
      .toBe("image/png");
    expect(detectCategoryImageMimeType(Uint8Array.from([0xff, 0xd8, 0xff, 0x00])))
      .toBe("image/jpeg");
    expect(detectCategoryImageMimeType(Uint8Array.from([
      0x52, 0x49, 0x46, 0x46, 0x00, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50,
    ]))).toBe("image/webp");
  });

  it("does not trust the browser-supplied filename or MIME type", () => {
    expect(detectCategoryImageMimeType(new TextEncoder().encode("<svg onload=alert(1)>"))).toBeNull();
    expect(detectCategoryImageMimeType(new Uint8Array([0x47, 0x49, 0x46, 0x38]))).toBeNull();
  });

  it("caps category images at 3 MiB", () => {
    expect(CATEGORY_IMAGE_MAX_BYTES).toBe(3 * 1024 * 1024);
  });
});
