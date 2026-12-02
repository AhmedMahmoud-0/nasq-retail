ALTER TABLE "user"
ADD COLUMN "isActive" BOOLEAN NOT NULL DEFAULT TRUE;

CREATE TABLE "Role" (
  "id" TEXT NOT NULL,
  "key" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "description" TEXT,
  "isSystem" BOOLEAN NOT NULL DEFAULT FALSE,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "Role_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Permission" (
  "id" TEXT NOT NULL,
  "key" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "group" TEXT NOT NULL,
  "description" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "Permission_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "UserRole" (
  "userId" TEXT NOT NULL,
  "roleId" TEXT NOT NULL,
  "assignedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "UserRole_pkey" PRIMARY KEY ("userId", "roleId")
);

CREATE TABLE "RolePermission" (
  "roleId" TEXT NOT NULL,
  "permissionId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "RolePermission_pkey" PRIMARY KEY ("roleId", "permissionId")
);

CREATE UNIQUE INDEX "Role_key_key" ON "Role"("key");
CREATE UNIQUE INDEX "Permission_key_key" ON "Permission"("key");
CREATE INDEX "UserRole_roleId_idx" ON "UserRole"("roleId");
CREATE INDEX "RolePermission_permissionId_idx" ON "RolePermission"("permissionId");

ALTER TABLE "UserRole"
ADD CONSTRAINT "UserRole_userId_fkey"
FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "UserRole"
ADD CONSTRAINT "UserRole_roleId_fkey"
FOREIGN KEY ("roleId") REFERENCES "Role"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "RolePermission"
ADD CONSTRAINT "RolePermission_roleId_fkey"
FOREIGN KEY ("roleId") REFERENCES "Role"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "RolePermission"
ADD CONSTRAINT "RolePermission_permissionId_fkey"
FOREIGN KEY ("permissionId") REFERENCES "Permission"("id") ON DELETE CASCADE ON UPDATE CASCADE;

INSERT INTO "Role" ("id", "key", "name", "description", "isSystem", "updatedAt") VALUES
('role_admin', 'admin', 'مدير النظام', 'صلاحيات إدارة النظام وجميع وحداته.', TRUE, CURRENT_TIMESTAMP),
('role_cashier', 'cashier', 'الكاشير', 'صلاحيات البيع المباشر والمهام التشغيلية المسموح بها.', TRUE, CURRENT_TIMESTAMP),
('role_customer', 'customer', 'العميل', 'صلاحيات المتجر والطلبات والملف الشخصي الخاص بالعميل.', TRUE, CURRENT_TIMESTAMP);

INSERT INTO "Permission" ("id", "key", "name", "group", "description", "updatedAt") VALUES
('perm_dashboard_view', 'dashboard.view', 'عرض لوحة الإدارة', 'dashboard', 'عرض لوحة الإدارة الداخلية.', CURRENT_TIMESTAMP),
('perm_users_view', 'users.view', 'عرض المستخدمين', 'users', 'عرض حسابات المستخدمين وأدوارهم.', CURRENT_TIMESTAMP),
('perm_users_manage', 'users.manage', 'إدارة المستخدمين', 'users', 'إنشاء الحسابات وتفعيلها وتعطيلها.', CURRENT_TIMESTAMP),
('perm_roles_view', 'roles.view', 'عرض الأدوار والصلاحيات', 'roles', 'عرض الأدوار ومصفوفة الصلاحيات.', CURRENT_TIMESTAMP),
('perm_roles_manage', 'roles.manage', 'إدارة تعيينات الأدوار', 'roles', 'تعيين الأدوار للمستخدمين.', CURRENT_TIMESTAMP),
('perm_catalog_view', 'catalog.view', 'عرض الكتالوج', 'catalog', 'عرض المنتجات والتصنيفات.', CURRENT_TIMESTAMP),
('perm_catalog_manage', 'catalog.manage', 'إدارة الكتالوج', 'catalog', 'إنشاء وتعديل المنتجات والتصنيفات.', CURRENT_TIMESTAMP),
('perm_inventory_view', 'inventory.view', 'عرض المخزون', 'inventory', 'عرض الأرصدة والتوفر دون تعديل.', CURRENT_TIMESTAMP),
('perm_inventory_manage', 'inventory.manage', 'إدارة المخزون', 'inventory', 'تنفيذ عمليات المخزون المصرح بها.', CURRENT_TIMESTAMP),
('perm_purchasing_view', 'purchasing.view', 'عرض المشتريات', 'purchasing', 'عرض الموردين والمشتريات.', CURRENT_TIMESTAMP),
('perm_purchasing_manage', 'purchasing.manage', 'إدارة المشتريات', 'purchasing', 'إدارة الموردين وأوامر الشراء والاستلام.', CURRENT_TIMESTAMP),
('perm_pos_access', 'pos.access', 'دخول نقطة البيع', 'pos', 'فتح واجهة نقطة البيع.', CURRENT_TIMESTAMP),
('perm_pos_sales_create', 'pos.sales.create', 'إنشاء مبيعات POS', 'pos', 'إنشاء عملية بيع داخل الفرع.', CURRENT_TIMESTAMP),
('perm_pos_sales_view', 'pos.sales.view', 'عرض مبيعات POS', 'pos', 'عرض سجل مبيعات نقطة البيع.', CURRENT_TIMESTAMP),
('perm_pos_shifts_manage', 'pos.shifts.manage', 'إدارة الورديات', 'pos', 'فتح وإغلاق الورديات وتسجيل حركات درج النقدية المسموحة.', CURRENT_TIMESTAMP),
('perm_customers_view', 'customers.view', 'عرض بيانات العملاء', 'customers', 'عرض بيانات العميل اللازمة لإتمام البيع.', CURRENT_TIMESTAMP),
('perm_customers_create', 'customers.create', 'إنشاء بيانات العملاء', 'customers', 'تسجيل عميل جديد عند الحاجة لإتمام البيع.', CURRENT_TIMESTAMP),
('perm_finance_view', 'finance.view', 'عرض الإدارة المالية', 'finance', 'عرض الحسابات والأرصدة والتقارير المالية.', CURRENT_TIMESTAMP),
('perm_finance_manage', 'finance.manage', 'إدارة الحسابات المالية', 'finance', 'إدارة القيود والحسابات والمدفوعات والمصروفات.', CURRENT_TIMESTAMP),
('perm_reports_view', 'reports.view', 'عرض التقارير', 'reports', 'عرض التقارير الإدارية والتشغيلية المصرح بها.', CURRENT_TIMESTAMP),
('perm_settings_manage', 'settings.manage', 'إدارة الإعدادات', 'settings', 'إدارة إعدادات المتجر والتشغيل.', CURRENT_TIMESTAMP),
('perm_audit_view', 'audit.view', 'عرض سجل التدقيق', 'audit', 'عرض سجل العمليات الحساسة.', CURRENT_TIMESTAMP),
('perm_store_view', 'store.view', 'عرض المتجر', 'store', 'تصفح واجهة المتجر.', CURRENT_TIMESTAMP),
('perm_orders_create_own', 'orders.create.own', 'إنشاء طلب خاص', 'orders', 'إنشاء طلب للعميل المسجل.', CURRENT_TIMESTAMP),
('perm_orders_view_own', 'orders.view.own', 'عرض الطلبات الخاصة', 'orders', 'عرض طلبات العميل نفسه فقط.', CURRENT_TIMESTAMP),
('perm_profile_view_own', 'profile.view.own', 'عرض الملف الشخصي', 'profile', 'عرض الملف الشخصي الخاص.', CURRENT_TIMESTAMP),
('perm_profile_manage_own', 'profile.manage.own', 'إدارة الملف الشخصي', 'profile', 'تعديل الملف الشخصي الخاص.', CURRENT_TIMESTAMP);

-- Admin receives every defined permission.
INSERT INTO "RolePermission" ("roleId", "permissionId")
SELECT 'role_admin', "id" FROM "Permission";

-- Cashier receives POS and limited operational permissions, never finance access.
INSERT INTO "RolePermission" ("roleId", "permissionId")
SELECT 'role_cashier', "id" FROM "Permission"
WHERE "key" IN (
  'dashboard.view', 'catalog.view', 'inventory.view', 'pos.access',
  'pos.sales.create', 'pos.sales.view', 'pos.shifts.manage',
  'customers.view', 'customers.create'
);

-- Customer access is limited to their own storefront, orders, and profile.
INSERT INTO "RolePermission" ("roleId", "permissionId")
SELECT 'role_customer', "id" FROM "Permission"
WHERE "key" IN (
  'store.view', 'orders.create.own', 'orders.view.own',
  'profile.view.own', 'profile.manage.own'
);
