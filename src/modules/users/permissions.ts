export const ROLE_KEYS = ["admin", "cashier", "customer"] as const;
export type RoleKey = (typeof ROLE_KEYS)[number];

export const PERMISSION_KEYS = [
  "dashboard.view",
  "users.view",
  "users.manage",
  "roles.view",
  "roles.manage",
  "catalog.view",
  "catalog.manage",
  "inventory.view",
  "inventory.manage",
  "purchasing.view",
  "purchasing.manage",
  "suppliers.view",
  "suppliers.manage",
  "pos.access",
  "pos.sales.create",
  "pos.sales.view",
  "pos.shifts.manage",
  "customers.view",
  "customers.create",
  "finance.view",
  "finance.manage",
  "reports.view",
  "settings.manage",
  "audit.view",
  "store.view",
  "orders.view",
  "orders.manage",
  "orders.create.own",
  "orders.view.own",
  "profile.view.own",
  "profile.manage.own",
] as const;

export type PermissionKey = (typeof PERMISSION_KEYS)[number];

export const ROLE_LABELS: Record<RoleKey, string> = {
  admin: "مدير النظام",
  cashier: "الكاشير",
  customer: "العميل",
};

export const PERMISSION_LABELS: Record<PermissionKey, string> = {
  "dashboard.view": "عرض لوحة الإدارة",
  "users.view": "عرض المستخدمين",
  "users.manage": "إدارة المستخدمين",
  "roles.view": "عرض الأدوار والصلاحيات",
  "roles.manage": "إدارة تعيينات الأدوار",
  "catalog.view": "عرض الكتالوج",
  "catalog.manage": "إدارة الكتالوج",
  "inventory.view": "عرض المخزون",
  "inventory.manage": "إدارة المخزون",
  "purchasing.view": "عرض المشتريات",
  "purchasing.manage": "إدارة المشتريات",
  "suppliers.view": "عرض الموردين وسجلاتهم",
  "suppliers.manage": "إدارة بيانات الموردين",
  "pos.access": "دخول نقطة البيع",
  "pos.sales.create": "إنشاء مبيعات POS",
  "pos.sales.view": "عرض مبيعات POS",
  "pos.shifts.manage": "إدارة الورديات",
  "customers.view": "عرض بيانات العملاء",
  "customers.create": "إنشاء بيانات العملاء",
  "finance.view": "عرض الإدارة المالية",
  "finance.manage": "إدارة الحسابات المالية",
  "reports.view": "عرض التقارير",
  "settings.manage": "إدارة الإعدادات",
  "audit.view": "عرض سجل التدقيق",
  "store.view": "عرض المتجر",
  "orders.view": "عرض وإدارة الطلبات الإلكترونية",
  "orders.manage": "تحديث حالات الطلبات الإلكترونية",
  "orders.create.own": "إنشاء طلب خاص",
  "orders.view.own": "عرض الطلبات الخاصة",
  "profile.view.own": "عرض الملف الشخصي",
  "profile.manage.own": "إدارة الملف الشخصي",
};

export const PERMISSION_GROUP_LABELS: Record<string, string> = {
  dashboard: "لوحة الإدارة",
  users: "المستخدمون",
  roles: "الأدوار والصلاحيات",
  catalog: "الكتالوج",
  inventory: "المخزون",
  purchasing: "المشتريات",
  suppliers: "الموردون",
  pos: "نقطة البيع",
  customers: "العملاء",
  finance: "الإدارة المالية",
  reports: "التقارير",
  settings: "الإعدادات",
  audit: "سجل التدقيق",
  store: "المتجر",
  orders: "الطلبات",
  profile: "الملف الشخصي",
};

export const ROLE_PERMISSION_KEYS: Record<RoleKey, readonly PermissionKey[]> = {
  admin: PERMISSION_KEYS,
  cashier: [
    "dashboard.view",
    "catalog.view",
    "inventory.view",
    "pos.access",
    "pos.sales.create",
    "pos.sales.view",
    "pos.shifts.manage",
    "customers.view",
    "customers.create",
  ],
  customer: [
    "store.view",
    "orders.create.own",
    "orders.view.own",
    "profile.view.own",
    "profile.manage.own",
  ],
};

export function hasPermissionFromRoleKeys(
  roleKeys: readonly string[],
  permission: PermissionKey,
): boolean {
  return roleKeys.some((roleKey) =>
    ROLE_KEYS.includes(roleKey as RoleKey)
      ? ROLE_PERMISSION_KEYS[roleKey as RoleKey].includes(permission)
      : false,
  );
}

export function validateRoleAssignment(roleKeys: readonly string[]): boolean {
  // V1 assigns exactly one built-in identity role per account.
  return roleKeys.length === 1 && ROLE_KEYS.includes(roleKeys[0] as RoleKey);
}
