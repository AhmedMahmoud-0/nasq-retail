import { describe, expect, it } from "vitest";
import { getDashboardNavigation } from "../../src/modules/users/navigation";
import { ROLE_PERMISSION_KEYS, type RoleKey } from "../../src/modules/users/permissions";

describe("dashboard navigation permissions", () => {
  it.each([
    [
      "admin",
      [
        "/dashboard",
        "/dashboard/pos",
        "/dashboard/pos/sales",
        "/dashboard/orders",
        "/dashboard/products",
        "/dashboard/categories",
        "/dashboard/inventory",
        "/dashboard/suppliers",
        "/dashboard/purchasing",
        "/dashboard/finance/chart-of-accounts",
        "/dashboard/finance/journal-entries",
        "/dashboard/finance/cash-accounts",
        "/dashboard/finance/cash-movements",
        "/dashboard/finance/expenses",
        "/dashboard/finance/reports",
        "/dashboard/users",
        "/dashboard/roles",
        "/dashboard/settings",
        "/dashboard/audit",
      ],
    ],
    ["cashier", ["/dashboard", "/dashboard/pos", "/dashboard/pos/sales", "/dashboard/inventory"]],
    ["customer", []],
  ] as const)("shows only routes granted to the %s role", (role, expectedRoutes) => {
    const permissions = new Set<string>(ROLE_PERMISSION_KEYS[role as RoleKey]);
    const navigation = getDashboardNavigation(permissions);
    expect(navigation.map((item) => item.href)).toEqual(expectedRoutes);
  });

  it("does not infer access from an unrecognized permission", () => {
    const navigation = getDashboardNavigation(new Set(["unknown.permission"]));
    expect(navigation).toEqual([]);
  });
});
