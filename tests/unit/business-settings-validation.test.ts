import { describe, expect, it } from "vitest";
import { parseBusinessSettingsInput } from "../../src/modules/settings/validation";

describe("business settings validation", () => {
  it("accepts a valid store name, currency code, and IANA time zone", () => {
    expect(parseBusinessSettingsInput({
      storeName: "نَسَق",
      currencyCode: "EGP",
      timeZone: "Africa/Cairo",
    })).toEqual({
      storeName: "نَسَق",
      currencyCode: "EGP",
      timeZone: "Africa/Cairo",
    });
  });

  it("normalizes the currency code to uppercase", () => {
    expect(parseBusinessSettingsInput({
      storeName: "نَسَق",
      currencyCode: "egp",
      timeZone: "UTC",
    }).currencyCode).toBe("EGP");
  });

  it("rejects currency values that are not three letters", () => {
    expect(() => parseBusinessSettingsInput({
      storeName: "نَسَق",
      currencyCode: "EGP1",
      timeZone: "Africa/Cairo",
    })).toThrow("رمز العملة");
  });

  it("rejects an unknown time zone", () => {
    expect(() => parseBusinessSettingsInput({
      storeName: "نَسَق",
      currencyCode: "EGP",
      timeZone: "Mars/Olympus",
    })).toThrow("المنطقة الزمنية");
  });

  it("rejects unexpected fields", () => {
    expect(() => parseBusinessSettingsInput({
      storeName: "نَسَق",
      currencyCode: "EGP",
      timeZone: "UTC",
      isAdmin: true,
    })).toThrow("حقول غير مسموح بها");
  });
});
