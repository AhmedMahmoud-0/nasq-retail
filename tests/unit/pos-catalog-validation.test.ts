import { describe, expect, it } from "vitest";
import { parsePosCatalogQuery } from "../../src/modules/pos/pos-catalog-validation";

describe("POS catalog query validation", () => {
  it("trims search text and applies the default page", () => {
    expect(parsePosCatalogQuery(new URLSearchParams("search=%20%20قميص%20%20"))).toEqual({
      search: "قميص",
      categoryId: null,
      page: 1,
      barcode: null,
    });
  });

  it("accepts category and bounded page filters", () => {
    expect(parsePosCatalogQuery(new URLSearchParams("categoryId=category-1&page=3"))).toMatchObject({
      categoryId: "category-1",
      page: 3,
    });
  });

  it("accepts a scanner barcode without requiring the product to be published online", () => {
    expect(parsePosCatalogQuery(new URLSearchParams("barcode=6221234567890"))).toMatchObject({
      barcode: "6221234567890",
      search: "",
      categoryId: null,
    });
  });

  it("rejects excessive search length and invalid barcode characters", () => {
    expect(() => parsePosCatalogQuery(new URLSearchParams(`search=${"x".repeat(101)}`))).toThrowError(/100 حرف/);
    expect(() => parsePosCatalogQuery(new URLSearchParams("barcode=622-12%20bad"))).toThrowError(/الباركود غير صالحة/);
  });

  it("rejects ambiguous lookups and invalid page numbers", () => {
    expect(() => parsePosCatalogQuery(new URLSearchParams("search=shirt&barcode=6221234567890"))).toThrowError(/وليس كليهما/);
    expect(() => parsePosCatalogQuery(new URLSearchParams("page=0"))).toThrowError(/رقم صفحة النتائج/);
  });
});
