import { describe, expect, it } from "vitest";
import { hasPermissionFromRoleKeys, ROLE_PERMISSION_KEYS, validateRoleAssignment } from "../../src/modules/users/permissions";

describe("NASQ role permission policy", () => {
  it("grants the admin role all registered permissions", () => {
    expect(ROLE_PERMISSION_KEYS.admin.length).toBeGreaterThan(0);
    expect(hasPermissionFromRoleKeys(["admin"], "finance.manage")).toBe(true);
    expect(hasPermissionFromRoleKeys(["admin"], "users.manage")).toBe(true);
  });

  it("does not grant financial access to cashier", () => {
    expect(hasPermissionFromRoleKeys(["cashier"], "pos.sales.create")).toBe(true);
    expect(hasPermissionFromRoleKeys(["cashier"], "pos.sales.view")).toBe(true);
    expect(hasPermissionFromRoleKeys(["cashier"], "finance.view")).toBe(false);
    expect(hasPermissionFromRoleKeys(["cashier"], "finance.manage")).toBe(false);
  });

  it("limits customer permissions to own storefront data", () => {
    expect(hasPermissionFromRoleKeys(["customer"], "store.view")).toBe(true);
    expect(hasPermissionFromRoleKeys(["customer"], "orders.view.own")).toBe(true);
    expect(hasPermissionFromRoleKeys(["customer"], "users.manage")).toBe(false);
    expect(hasPermissionFromRoleKeys(["customer"], "finance.view")).toBe(false);
  });

  it("assigns exactly one of the three built-in identity roles per account", () => {
    expect(validateRoleAssignment(["admin"])).toBe(true);
    expect(validateRoleAssignment(["cashier"])).toBe(true);
    expect(validateRoleAssignment(["customer"])).toBe(true);
    expect(validateRoleAssignment(["admin", "cashier"])).toBe(false);
    expect(validateRoleAssignment(["customer", "cashier"])).toBe(false);
    expect(validateRoleAssignment(["cashier", "cashier"])).toBe(false);
    expect(validateRoleAssignment(["unknown"])).toBe(false);
    expect(validateRoleAssignment([])).toBe(false);
  });
});
