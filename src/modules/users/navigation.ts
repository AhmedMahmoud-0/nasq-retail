import type { PermissionKey } from "./permissions";

export type DashboardNavigationIcon = "dashboard" | "categories" | "users" | "roles" | "settings" | "audit";

export type DashboardNavigationHref = "/dashboard" | "/dashboard/categories" | "/dashboard/users" | "/dashboard/roles" | "/dashboard/settings" | "/dashboard/audit";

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
    label: "التصنيفات",
    href: "/dashboard/categories",
    permission: "catalog.manage",
    icon: "categories",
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
