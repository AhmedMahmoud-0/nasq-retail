import { describe, expect, it } from "vitest";
import { parseCreateSupplierInput, parseUpdateSupplierInput } from "../../src/modules/suppliers/validation";

describe("supplier validation", () => {
  it("normalizes supplier code and email and accepts optional contact fields", () => {
    expect(parseCreateSupplierInput({
      code: "  sup-01 ",
      name: "  مورد الأقمشة  ",
      email: "SALES@EXAMPLE.COM",
      phone: "+20 100 000 0000",
      isActive: true,
    })).toEqual({
      code: "SUP-01",
      name: "مورد الأقمشة",
      contactPerson: null,
      phone: "+20 100 000 0000",
      email: "sales@example.com",
      address: null,
      notes: null,
      isActive: true,
    });
  });

  it.each([
    [{ code: "A", name: "مورد" }, "كود المورد"],
    [{ code: "SUP-02", name: "مورد", email: "not-an-email" }, "البريد الإلكتروني"],
    [{ code: "SUP-03", name: "مورد", isActive: "yes" }, "حالة المورد"],
    [{ code: "SUP-04", name: "مورد", unexpected: true }, "حقول غير مسموح بها"],
  ])("rejects invalid create input %j", (input, message) => {
    expect(() => parseCreateSupplierInput(input)).toThrow(message);
  });

  it("normalizes Arabic-Indic phone digits", () => {
    expect(parseCreateSupplierInput({ code: "SUP-AR", name: "مورد تجريبي", phone: "+٢٠ ١٠٠ ٣٣٣ ٤٤٤٤" }).phone)
      .toBe("+20 100 333 4444");
  });

  it("accepts partial updates including supplier status and code", () => {
    expect(parseUpdateSupplierInput({ code: "sup-new", isActive: false, phone: null })).toEqual({
      code: "SUP-NEW",
      isActive: false,
      phone: null,
    });
  });

  it("rejects empty updates and unknown keys", () => {
    expect(() => parseUpdateSupplierInput({})).toThrow("لم يتم إرسال أي بيانات");
    expect(() => parseUpdateSupplierInput({ openingBalance: 100 })).toThrow("حقول غير مسموح بها");
  });
});
