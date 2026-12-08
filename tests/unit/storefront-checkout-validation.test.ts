import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { parseStorefrontCheckoutInput } from "../../src/modules/storefront/checkout-validation";
import {
  parseCreateStorefrontShippingOptionInput,
  parseStorefrontPaymentOptionToggle,
  parseUpdateStorefrontShippingOptionInput,
} from "../../src/modules/storefront/checkout-settings-validation";

const validGuestInput = () => ({
  idempotencyKey: randomUUID(),
  items: [{ variantId: "variant-1", quantity: 2, expectedUnitPrice: "425.00" }],
  addressId: null,
  customerName: "عميل نَسَق",
  phone: "01012345678",
  email: "customer@example.test",
  governorate: "القاهرة",
  city: "مدينة نصر",
  district: "الحي السابع",
  streetAddress: "شارع الاختبار 10",
  buildingNumber: "8",
  floor: "3",
  apartment: "7",
  landmark: "بجوار المتجر",
  deliveryNotes: "اتصل قبل الوصول",
  shippingOptionId: "shipping-option-1",
  expectedShippingFee: "35.00",
  paymentOptionCode: "CASH_ON_DELIVERY",
});

describe("storefront checkout validation", () => {
  it("accepts a complete guest checkout and normalizes money and phone values", () => {
    const parsed = parseStorefrontCheckoutInput({ ...validGuestInput(), expectedShippingFee: "35", phone: "010 1234 5678" });
    expect(parsed).toMatchObject({
      customerName: "عميل نَسَق",
      phone: "01012345678",
      expectedShippingFee: "35.00",
      items: [{ variantId: "variant-1", quantity: 2, expectedUnitPrice: "425.00" }],
    });
  });

  it("accepts an authenticated checkout using an address id without trusting client address fields", () => {
    const parsed = parseStorefrontCheckoutInput({
      ...validGuestInput(),
      addressId: "saved-address-1",
      customerName: "",
      phone: "",
      governorate: "",
      city: "",
      streetAddress: "",
    });
    expect(parsed.addressId).toBe("saved-address-1");
  });

  it("rejects duplicate variants, invalid quantities and more than 50 cart lines", () => {
    const input = validGuestInput();
    expect(() => parseStorefrontCheckoutInput({ ...input, items: [input.items[0], input.items[0]] })).toThrow(/متغير مكرر/);
    expect(() => parseStorefrontCheckoutInput({ ...input, items: [{ ...input.items[0], quantity: 100 }] })).toThrow(/الكمية/);
    expect(() => parseStorefrontCheckoutInput({ ...input, items: Array.from({ length: 51 }, (_, index) => ({ variantId: `variant-${index}`, quantity: 1, expectedUnitPrice: "10" })) })).toThrow(/50/);
  });

  it("rejects missing guest address fields, malformed phone, invalid email and invalid money", () => {
    const input = validGuestInput();
    expect(() => parseStorefrontCheckoutInput({ ...input, streetAddress: " " })).toThrow(/الشارع/);
    expect(() => parseStorefrontCheckoutInput({ ...input, phone: "not-a-phone" })).toThrow(/الهاتف/);
    expect(() => parseStorefrontCheckoutInput({ ...input, email: "not-an-email" })).toThrow(/البريد الإلكتروني/);
    expect(() => parseStorefrontCheckoutInput({ ...input, expectedShippingFee: "-1" })).toThrow(/تكلفة الشحن/);
  });

  it("rejects unsupported fields and malformed idempotency keys", () => {
    const input = validGuestInput();
    expect(() => parseStorefrontCheckoutInput({ ...input, userId: "someone-else" })).toThrow(/حقول غير مسموح/);
    expect(() => parseStorefrontCheckoutInput({ ...input, idempotencyKey: "not-a-uuid" })).toThrow(/مفتاح/);
  });
});


describe("storefront checkout settings validation", () => {
  it("normalizes shipping fees and covered governorates", () => {
    expect(parseCreateStorefrontShippingOptionInput({
      name: "  شحن القاهرة  ", description: "  توصيل عادي  ", fee: "35", coveredGovernorates: [" القاهرة ", "الجيزة"], isActive: true,
    })).toEqual({
      name: "شحن القاهرة", description: "توصيل عادي", fee: "35.00", coveredGovernorates: ["القاهرة", "الجيزة"], isActive: true,
    });
  });

  it("rejects negative fees, duplicated governorates and unknown settings fields", () => {
    const valid = { name: "شحن عادي", description: "", fee: "25.00", coveredGovernorates: ["القاهرة"], isActive: true };
    expect(() => parseCreateStorefrontShippingOptionInput({ ...valid, fee: "-1" })).toThrow(/تكلفة الشحن/);
    expect(() => parseCreateStorefrontShippingOptionInput({ ...valid, coveredGovernorates: ["القاهرة", " القاهرة "] })).toThrow(/مكرر/);
    expect(() => parseCreateStorefrontShippingOptionInput({ ...valid, branchId: "branch-1" })).toThrow(/حقول غير مسموح/);
  });

  it("accepts partial shipping updates and rejects empty updates", () => {
    expect(parseUpdateStorefrontShippingOptionInput({ isActive: false })).toEqual({ isActive: false });
    expect(() => parseUpdateStorefrontShippingOptionInput({})).toThrow(/لم يتم إرسال/);
  });

  it("only allows toggling the seeded cash-on-delivery method", () => {
    expect(parseStorefrontPaymentOptionToggle({ code: "cash_on_delivery", isActive: true })).toEqual({ code: "CASH_ON_DELIVERY", isActive: true });
    expect(() => parseStorefrontPaymentOptionToggle({ code: "CARD", isActive: true })).toThrow(/غير مدعومة/);
  });
});
