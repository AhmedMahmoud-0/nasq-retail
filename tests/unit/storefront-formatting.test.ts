import { describe, expect, it } from "vitest";
import { formatStorefrontCurrency } from "../../src/modules/storefront/storefront-formatting";

describe("storefront currency formatting", () => {
  it("formats valid store currency codes using the Arabic Egypt locale", () => {
    const formatted = formatStorefrontCurrency("123.45", "EGP");
    expect(formatted).toContain("١٢٣");
    expect(formatted.length).toBeGreaterThan(5);
  });

  it("falls back to EGP for invalid currency codes and zero for invalid amounts", () => {
    const formatted = formatStorefrontCurrency("not-a-number", "INVALID");
    expect(formatted).toContain("٠");
    expect(formatted.length).toBeGreaterThan(3);
  });
});
