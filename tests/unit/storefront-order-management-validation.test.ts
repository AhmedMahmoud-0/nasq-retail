import { describe, expect, it } from "vitest";
import {
  parseGuestOrderTrackingInput,
  parseStorefrontOrderListQuery,
  parseUpdateStorefrontOrderStatusInput,
} from "../../src/modules/storefront/order-management-validation";

describe("storefront order management validation", () => {
  it("parses bounded order list filters and pagination", () => {
    const query = parseStorefrontOrderListQuery(new URLSearchParams(
      "q=WEB-00000012&status=PREPARING&paymentStatus=PENDING&from=2026-12-01&to=2026-12-08&page=2&pageSize=10",
    ));
    expect(query).toMatchObject({
      q: "WEB-00000012",
      status: "PREPARING",
      paymentStatus: "PENDING",
      page: 2,
      pageSize: 10,
    });
    expect(query.from?.toISOString()).toBe("2026-12-01T00:00:00.000Z");
    expect(query.to?.toISOString()).toBe("2026-12-08T23:59:59.999Z");
  });

  it("rejects invalid status, dates, reversed ranges and oversized pagination", () => {
    expect(() => parseStorefrontOrderListQuery(new URLSearchParams("status=UNKNOWN"))).toThrow();
    expect(() => parseStorefrontOrderListQuery(new URLSearchParams("from=2026-02-30"))).toThrow();
    expect(() => parseStorefrontOrderListQuery(new URLSearchParams("from=2026-12-08&to=2026-12-01"))).toThrow();
    expect(() => parseStorefrontOrderListQuery(new URLSearchParams("pageSize=1000"))).toThrow();
    expect(() => parseStorefrontOrderListQuery(new URLSearchParams("paymentStatus=toString"))).toThrow();
  });

  it("accepts only a valid next status and a bounded public note", () => {
    expect(parseUpdateStorefrontOrderStatusInput({ status: "UNDER_REVIEW", publicNote: "تمت مراجعة الطلب." })).toEqual({
      status: "UNDER_REVIEW",
      publicNote: "تمت مراجعة الطلب.",
    });
    expect(parseUpdateStorefrontOrderStatusInput({ status: "CANCELLED" })).toEqual({ status: "CANCELLED", publicNote: null });
    expect(() => parseUpdateStorefrontOrderStatusInput({ status: "PAID" })).toThrow();
    expect(() => parseUpdateStorefrontOrderStatusInput({ status: "SHIPPED", userId: "forged" })).toThrow();
    expect(() => parseUpdateStorefrontOrderStatusInput({ status: "SHIPPED", publicNote: "x".repeat(501) })).toThrow();
    expect(() => parseUpdateStorefrontOrderStatusInput({ status: "SHIPPED", publicNote: 123 })).toThrow();
    expect(parseUpdateStorefrontOrderStatusInput({ status: "SHIPPED", publicNote: null })).toEqual({ status: "SHIPPED", publicNote: null });
  });

  it("validates guest tracking identity without accepting extra fields", () => {
    expect(parseGuestOrderTrackingInput({ orderNumber: "web-00000012", phone: "+20 10 1234 5678" })).toEqual({
      orderNumber: "WEB-00000012",
      phone: "+201012345678",
    });
    expect(() => parseGuestOrderTrackingInput({ orderNumber: "WEB-12", phone: "01012345678" })).toThrow();
    expect(() => parseGuestOrderTrackingInput({ orderNumber: "WEB-00000012", phone: "bad" })).toThrow();
    expect(() => parseGuestOrderTrackingInput({ orderNumber: "WEB-00000012", phone: "01012345678", userId: "forged" })).toThrow();
  });
});
