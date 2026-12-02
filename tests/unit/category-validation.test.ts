import { describe, expect, it } from "vitest";
import { parseCreateCategoryInput, parseUpdateCategoryInput } from "../../src/modules/catalog/validation";

describe("category input validation", () => {
  it("normalizes a valid root category", () => {
    expect(parseCreateCategoryInput({
      name: "  ملابس رجالية  ",
      description: "  ملابس المتجر  ",
      parentId: null,
      sortOrder: 3,
    })).toEqual({
      name: "ملابس رجالية",
      description: "ملابس المتجر",
      parentId: null,
      sortOrder: 3,
      isActive: true,
    });
  });

  it("accepts a valid child category", () => {
    expect(parseCreateCategoryInput({ name: "قمصان", parentId: "root-category-id" }).parentId)
      .toBe("root-category-id");
  });

  it("rejects a short or long name", () => {
    expect(() => parseCreateCategoryInput({ name: "أ" })).toThrow("اسم التصنيف");
    expect(() => parseCreateCategoryInput({ name: "س".repeat(81) })).toThrow("اسم التصنيف");
  });

  it("rejects an excessively long description", () => {
    expect(() => parseCreateCategoryInput({ name: "قمصان", description: "وصف".repeat(170) }))
      .toThrow("500 حرف");
  });

  it("rejects invalid ordering values", () => {
    expect(() => parseCreateCategoryInput({ name: "قمصان", sortOrder: -1 })).toThrow("الترتيب");
    expect(() => parseCreateCategoryInput({ name: "قمصان", sortOrder: 1.5 })).toThrow("الترتيب");
    expect(() => parseUpdateCategoryInput({ sortOrder: 10000 })).toThrow("الترتيب");
  });

  it("rejects unexpected fields", () => {
    expect(() => parseCreateCategoryInput({ name: "قمصان", isAdmin: true })).toThrow("حقول غير مسموح بها");
  });

  it("accepts partial updates without changing omitted fields", () => {
    expect(parseUpdateCategoryInput({ isActive: false })).toEqual({ isActive: false });
  });

  it("rejects an empty update", () => {
    expect(() => parseUpdateCategoryInput({})).toThrow("فارغة");
  });
});
