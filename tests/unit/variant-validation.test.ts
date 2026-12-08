import { describe, expect, it } from "vitest";
import {
  parseAddAttributeValuesInput,
  parseCreateAttributeInput,
  parseGenerateVariantsInput,
  parseUpdateProductVariantInput,
} from "../../src/modules/catalog/variant-validation";

describe("variant validation", () => {
  it("normalizes an attribute and its values", () => {
    expect(parseCreateAttributeInput({ name: "  اللون ", values: [" أسود ", "أبيض"] })).toEqual({
      name: "اللون",
      values: ["أسود", "أبيض"],
    });
  });

  it("rejects duplicate or excessive attribute values", () => {
    expect(() => parseCreateAttributeInput({ name: "اللون", values: ["أسود", " أسود "] })).toThrow("تكرار");
    expect(() => parseCreateAttributeInput({ name: "اللون", values: [] })).toThrow("قيمة واحدة");
    expect(() => parseCreateAttributeInput({ name: "ل", values: ["أسود"] })).toThrow("اسم الخاصية");
  });

  it("validates additional attribute values", () => {
    expect(parseAddAttributeValuesInput({ values: ["أحمر", "أخضر"] })).toEqual({ values: ["أحمر", "أخضر"] });
    expect(() => parseAddAttributeValuesInput({ values: ["أحمر", " أحمر "] })).toThrow("تكرار");
  });

  it("accepts valid generation axes and rejects duplicate attributes", () => {
    const valid = {
      axes: [
        { attributeId: "color", valueIds: ["black", "white"] },
        { attributeId: "size", valueIds: ["s", "m", "l"] },
      ],
    };
    expect(parseGenerateVariantsInput(valid)).toEqual(valid);
    expect(() => parseGenerateVariantsInput({ axes: [valid.axes[0], valid.axes[0]] })).toThrow("الخاصية نفسها");
  });

  it("enforces the maximum number of generated combinations", () => {
    expect(() => parseGenerateVariantsInput({
      axes: [
        { attributeId: "a", valueIds: Array.from({ length: 15 }, (_, i) => `a${i}`) },
        { attributeId: "b", valueIds: Array.from({ length: 15 }, (_, i) => `b${i}`) },
      ],
    })).toThrow("200 تركيبة");
  });

  it("normalizes an optional barcode and variant price override", () => {
    expect(parseUpdateProductVariantInput({ barcode: " 123456 ", priceOverride: "99.5", isActive: false })).toEqual({
      barcode: "123456",
      priceOverride: "99.50",
      isActive: false,
    });
    expect(parseUpdateProductVariantInput({ barcode: "", priceOverride: null })).toEqual({ barcode: null, priceOverride: null });
  });

  it("rejects invalid barcodes and prices", () => {
    expect(() => parseUpdateProductVariantInput({ barcode: "12 34" })).toThrow("الباركود");
    expect(() => parseUpdateProductVariantInput({ priceOverride: "1.234" })).toThrow("سعر الـVariant");
    expect(() => parseUpdateProductVariantInput({ sku: "CUSTOM" })).toThrow("حقول غير مسموح");
  });
});
