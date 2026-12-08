import { describe, expect, it } from "vitest";
import { parseCreateProductInput, parseUpdateProductInput } from "../../src/modules/catalog/product-validation";

describe("product input validation", () => {
  it("normalizes a valid product and fixes the monetary scale to two decimals", () => {
    expect(parseCreateProductInput({
      name: "  قميص قطني  ",
      description: "  قطن ناعم  ",
      categoryId: "category-123",
      basePrice: "249.5",
    })).toEqual({
      name: "قميص قطني",
      description: "قطن ناعم",
      categoryId: "category-123",
      basePrice: "249.50",
      isActive: true,
      isPublished: false,
    });
  });

  it("accepts a zero price and explicit publication state", () => {
    expect(parseCreateProductInput({
      name: "عينة مجانية",
      categoryId: "category-123",
      basePrice: "0",
      isPublished: true,
    })).toMatchObject({ basePrice: "0.00", isPublished: true });
  });

  it("rejects invalid names, descriptions, categories, and prices", () => {
    expect(() => parseCreateProductInput({ name: "أ", categoryId: "cat", basePrice: "10" })).toThrow("اسم المنتج");
    expect(() => parseCreateProductInput({ name: "قميص", categoryId: "cat", basePrice: "10", description: "وصف".repeat(700) })).toThrow("2000 حرف");
    expect(() => parseCreateProductInput({ name: "قميص", categoryId: "", basePrice: "10" })).toThrow("تصنيف");
    expect(() => parseCreateProductInput({ name: "قميص", categoryId: "cat", basePrice: "-1" })).toThrow("سعر المنتج");
    expect(() => parseCreateProductInput({ name: "قميص", categoryId: "cat", basePrice: "1.234" })).toThrow("سعر المنتج");
    expect(() => parseCreateProductInput({ name: "قميص", categoryId: "cat", basePrice: "1e3" })).toThrow("سعر المنتج");
  });

  it("rejects unknown properties and invalid status values", () => {
    expect(() => parseCreateProductInput({ name: "قميص", categoryId: "cat", basePrice: "10", isAdmin: true })).toThrow("حقول غير مسموح بها");
    expect(() => parseUpdateProductInput({ isPublished: "yes" })).toThrow("حالة نشر المنتج");
  });

  it("supports partial updates while rejecting an empty update", () => {
    expect(parseUpdateProductInput({ basePrice: "120" })).toEqual({ basePrice: "120.00" });
    expect(() => parseUpdateProductInput({})).toThrow("فارغة");
  });
});
