import { describe, expect, it } from "vitest";
import {
  parseActiveStatusInput,
  parseCreateManagedUserInput,
  parseRoleKeysInput,
} from "../../src/modules/users/validation";

describe("users and permissions input validation", () => {
  it("normalizes account email and accepts one built-in role", () => {
    expect(
      parseCreateManagedUserInput({
        name: "  Nasq Cashier  ",
        email: "CASHIER@EXAMPLE.TEST",
        password: "Nasq-Strong-Password-2026!",
        roleKeys: ["cashier"],
      }),
    ).toEqual({
      name: "Nasq Cashier",
      email: "cashier@example.test",
      password: "Nasq-Strong-Password-2026!",
      roleKeys: ["cashier"],
    });
  });

  it("rejects unexpected fields instead of silently accepting them", () => {
    expect(() =>
      parseCreateManagedUserInput({
        name: "Nasq User",
        email: "user@example.test",
        password: "Nasq-Strong-Password-2026!",
        roleKeys: ["cashier"],
        isAdmin: true,
      }),
    ).toThrow();
  });

  it("does not allow a customer role to be combined with staff roles", () => {
    expect(() => parseRoleKeysInput({ roleKeys: ["customer", "cashier"] })).toThrow();
    expect(() => parseRoleKeysInput({ roleKeys: ["cashier", "cashier"] })).toThrow();
  });

  it("requires an explicit boolean active state", () => {
    expect(parseActiveStatusInput({ isActive: false })).toBe(false);
    expect(() => parseActiveStatusInput({ isActive: "false" })).toThrow();
    expect(() => parseActiveStatusInput({ isActive: true, role: "admin" })).toThrow();
  });
});
