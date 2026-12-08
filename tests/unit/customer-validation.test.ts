import { describe, expect, it } from "vitest";
import { parseCustomerAddressInput, parseCustomerProfileInput, parseFavoriteProductInput } from "../../src/modules/customers/customer-validation";
import { parseGuestFavoriteIds } from "../../src/lib/guest-favorites";

const validAddress = {
  label: "المنزل", recipientName: "مستخدم نَسَق", phone: "01012345678", governorate: "القاهرة",
  city: "مدينة نصر", district: "الحي السابع", streetAddress: "شارع مثال 12", buildingNumber: "8",
  floor: "3", apartment: "7", landmark: "بجوار المتجر", deliveryNotes: "اتصل قبل الوصول", isDefault: true,
};

describe("customer account validation", () => {
  it("normalizes a customer profile phone and validates the name", () => {
    expect(parseCustomerProfileInput({ name: "عميل نَسَق", phone: "010 1234 5678" })).toEqual({ name: "عميل نَسَق", phone: "01012345678" });
  });

  it("rejects invalid phone numbers and unexpected profile fields", () => {
    expect(() => parseCustomerProfileInput({ name: "عميل", phone: "abc" })).toThrow();
    expect(() => parseCustomerProfileInput({ name: "عميل", phone: "01012345678", role: "admin" })).toThrow();
  });

  it("accepts complete delivery addresses and trims optional fields", () => {
    expect(parseCustomerAddressInput({ ...validAddress, district: " الحي السابع " })).toMatchObject({ district: "الحي السابع", isDefault: true });
  });

  it("rejects incomplete addresses, malformed phone numbers and non-boolean default flags", () => {
    expect(() => parseCustomerAddressInput({ ...validAddress, streetAddress: " " })).toThrow();
    expect(() => parseCustomerAddressInput({ ...validAddress, phone: "phone" })).toThrow();
    expect(() => parseCustomerAddressInput({ ...validAddress, isDefault: "true" })).toThrow();
  });

  it("accepts a product id only for favorite writes", () => {
    expect(parseFavoriteProductInput({ productId: "product-1" })).toEqual({ productId: "product-1" });
    expect(() => parseFavoriteProductInput({ productId: "product-1", userId: "other-user" })).toThrow();
  });

  it("parses, deduplicates and bounds guest favorite ids from browser storage", () => {
    expect(parseGuestFavoriteIds(JSON.stringify(["product-1", "product-1", "", 12, "product-2"]))).toEqual(["product-1", "product-2"]);
    expect(parseGuestFavoriteIds("not-json")).toEqual([]);
    expect(parseGuestFavoriteIds(null)).toEqual([]);
  });
});
