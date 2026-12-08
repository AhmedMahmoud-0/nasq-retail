import { describe, expect, it } from "vitest";
import {
  PRODUCT_CSV_HEADERS,
  buildProductCsvTemplate,
  buildProductsCsv,
  parseProductsCsv,
} from "../../src/modules/catalog/product-csv";

const validCsv = [
  "name,description,category_slug,base_price,is_active,is_published",
  '"قميص قطني","وصف, مع فاصلة",mens-shirts,249.5,true,false',
].join("\r\n");

describe("product CSV administration", () => {
  it("parses quoted commas and normalizes product fields", () => {
    expect(parseProductsCsv(validCsv)).toEqual([{
      line: 2,
      name: "قميص قطني",
      description: "وصف, مع فاصلة",
      categorySlug: "mens-shirts",
      basePrice: "249.50",
      isActive: true,
      isPublished: false,
    }]);
  });

  it("supports escaped quotes and multiline descriptions", () => {
    const csv = [
      "name,description,category_slug,base_price",
      '"قميص ""كلاسيك""","السطر الأول',
      'السطر الثاني",shirts,100',
    ].join("\n");
    const [row] = parseProductsCsv(csv);
    expect(row.name).toBe('قميص "كلاسيك"');
    expect(row.description).toBe("السطر الأول\nالسطر الثاني");
  });

  it("rejects duplicate or unsupported headers and malformed quoting", () => {
    expect(() => parseProductsCsv("name,name,category_slug,base_price\nقميص,قميص,shirts,10")).toThrow("مكرر");
    expect(() => parseProductsCsv("name,category_slug,base_price,role\nقميص,shirts,10,admin")).toThrow("غير مدعوم");
    expect(() => parseProductsCsv('name,category_slug,base_price\n"قميص,shirts,10')).toThrow("غير مغلقة");
    expect(() => parseProductsCsv('name,category_slug,base_price\n"قميص"oops,shirts,10')).toThrow("بعد إغلاق الحقل");
  });

  it("validates required fields, prices, status values, and row count", () => {
    expect(() => parseProductsCsv("name,category_slug\nقميص,shirts")).toThrow("base_price مطلوب");
    expect(() => parseProductsCsv("name,category_slug,base_price\nقميص,shirts,-10")).toThrow("سعر المنتج");
    expect(() => parseProductsCsv("name,category_slug,base_price,is_active\nقميص,shirts,10,yes")).toThrow("حالة التفعيل");
    const tooManyRows = ["name,category_slug,base_price", ...Array.from({ length: 1001 }, (_, index) => `قميص ${index},shirts,10`)].join("\n");
    expect(() => parseProductsCsv(tooManyRows)).toThrow("1000 منتج");
  });

  it("builds a UTF-8 template and safely exports formula-like text", () => {
    expect(buildProductCsvTemplate()).toBe(`\uFEFF${PRODUCT_CSV_HEADERS.join(",")}\r\n`);
    const csv = buildProductsCsv([{
      name: "=HYPERLINK(\"x\")",
      description: "+formula",
      categorySlug: "shirts",
      basePrice: "10.00",
      isActive: true,
      isPublished: false,
    }]);
    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(csv).toContain("'=HYPERLINK(");
    expect(csv).toContain("'+formula");
  });
});
