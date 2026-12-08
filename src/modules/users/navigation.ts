import type { PermissionKey } from "./permissions";

export type DashboardNavigationIcon = "dashboard" | "pos" | "products" | "categories" | "inventory" | "suppliers" | "purchasing" | "finance" | "users" | "roles" | "settings" | "audit" | "orders";

export type DashboardNavigationHref = "/dashboard" | "/dashboard/pos" | "/dashboard/pos/sales" | "/dashboard/products" | "/dashboard/categories" | "/dashboard/inventory" | "/dashboard/suppliers" | "/dashboard/purchasing" | "/dashboard/finance/chart-of-accounts" | "/dashboard/finance/journal-entries" | "/dashboard/finance/cash-accounts" | "/dashboard/finance/cash-movements" | "/dashboard/finance/expenses" | "/dashboard/finance/reports" | "/dashboard/users" | "/dashboard/roles" | "/dashboard/settings" | "/dashboard/audit" | "/dashboard/orders";

export interface DashboardNavigationItem {
  label: string;
  href: DashboardNavigationHref;
  permission: PermissionKey;
  icon: DashboardNavigationIcon;
}

export const DASHBOARD_NAVIGATION_ITEMS: readonly DashboardNavigationItem[] = [
  {
    label: "لوحة التحكم",
    href: "/dashboard",
    permission: "dashboard.view",
    icon: "dashboard",
  },
  {
    label: "نقطة البيع",
    href: "/dashboard/pos",
    permission: "pos.access",
    icon: "pos",
  },
  {
    label: "سجل مبيعات POS",
    href: "/dashboard/pos/sales",
    permission: "pos.sales.view",
    icon: "pos",
  },
  {
    label: "الطلبات الإلكترونية",
    href: "/dashboard/orders",
    permission: "orders.view",
    icon: "orders",
  },
  {
    label: "المنتجات",
    href: "/dashboard/products",
    permission: "catalog.manage",
    icon: "products",
  },
  {
    label: "التصنيفات",
    href: "/dashboard/categories",
    permission: "catalog.manage",
    icon: "categories",
  },
  {
    label: "المخزون",
    href: "/dashboard/inventory",
    permission: "inventory.view",
    icon: "inventory",
  },
  {
    label: "الموردون",
    href: "/dashboard/suppliers",
    permission: "suppliers.view",
    icon: "suppliers",
  },
  {
    label: "المشتريات",
    href: "/dashboard/purchasing",
    permission: "purchasing.view",
    icon: "purchasing",
  },
  {
    label: "دليل الحسابات",
    href: "/dashboard/finance/chart-of-accounts",
    permission: "finance.view",
    icon: "finance",
  },
  {
    label: "القيود اليومية",
    href: "/dashboard/finance/journal-entries",
    permission: "finance.view",
    icon: "finance",
  },
  {
    label: "الخزينة والبنوك",
    href: "/dashboard/finance/cash-accounts",
    permission: "finance.view",
    icon: "finance",
  },
  {
    label: "المقبوضات والمدفوعات",
    href: "/dashboard/finance/cash-movements",
    permission: "finance.view",
    icon: "finance",
  },
  {
    label: "المصروفات",
    href: "/dashboard/finance/expenses",
    permission: "finance.view",
    icon: "finance",
  },
  {
    label: "التقارير المالية",
    href: "/dashboard/finance/reports",
    permission: "finance.view",
    icon: "finance",
  },
  {
    label: "المستخدمون",
    href: "/dashboard/users",
    permission: "users.view",
    icon: "users",
  },
  {
    label: "الأدوار والصلاحيات",
    href: "/dashboard/roles",
    permission: "roles.view",
    icon: "roles",
  },
  {
    label: "إعدادات النشاط",
    href: "/dashboard/settings",
    permission: "settings.manage",
    icon: "settings",
  },
  {
    label: "سجل التدقيق",
    href: "/dashboard/audit",
    permission: "audit.view",
    icon: "audit",
  },
];

export function getDashboardNavigation(
  grantedPermissions: ReadonlySet<string>,
): DashboardNavigationItem[] {
  return DASHBOARD_NAVIGATION_ITEMS.filter((item) =>
    grantedPermissions.has(item.permission),
  ).map((item) => ({ ...item }));
}
