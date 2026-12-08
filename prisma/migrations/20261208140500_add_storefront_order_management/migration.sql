CREATE TABLE "StorefrontOrderStatusHistory" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "fromStatus" "StorefrontOrderStatus",
    "toStatus" "StorefrontOrderStatus" NOT NULL,
    "publicNote" VARCHAR(500),
    "actorUserId" TEXT,
    "actorName" VARCHAR(100) NOT NULL,
    "actorEmail" VARCHAR(254),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "StorefrontOrderStatusHistory_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "StorefrontOrderStatusHistory_orderId_createdAt_idx"
ON "StorefrontOrderStatusHistory"("orderId", "createdAt");
CREATE INDEX "StorefrontOrderStatusHistory_actorUserId_createdAt_idx"
ON "StorefrontOrderStatusHistory"("actorUserId", "createdAt");

ALTER TABLE "StorefrontOrderStatusHistory"
ADD CONSTRAINT "StorefrontOrderStatusHistory_orderId_fkey"
FOREIGN KEY ("orderId") REFERENCES "StorefrontOrder"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "StorefrontOrderStatusHistory"
ADD CONSTRAINT "StorefrontOrderStatusHistory_actorUserId_fkey"
FOREIGN KEY ("actorUserId") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

INSERT INTO "Permission" ("id", "key", "name", "group", "description", "updatedAt") VALUES
('perm_orders_view', 'orders.view', 'عرض وإدارة الطلبات الإلكترونية', 'orders', 'عرض الطلبات الإلكترونية وتفاصيلها في لوحة الإدارة.', CURRENT_TIMESTAMP),
('perm_orders_manage', 'orders.manage', 'تحديث حالات الطلبات الإلكترونية', 'orders', 'تغيير حالة الطلب الإلكتروني وتوثيق تحديثاته.', CURRENT_TIMESTAMP);

INSERT INTO "RolePermission" ("roleId", "permissionId")
SELECT 'role_admin', "id" FROM "Permission"
WHERE "key" IN ('orders.view', 'orders.manage');

-- Existing orders receive an initial timeline event so their tracking history is complete.
INSERT INTO "StorefrontOrderStatusHistory"
("id", "orderId", "fromStatus", "toStatus", "publicNote", "actorUserId", "actorName", "actorEmail", "createdAt")
SELECT
  'order_status_initial_' || md5(order_row."id"),
  order_row."id",
  NULL,
  order_row."status",
  CASE WHEN order_row."status" = 'RECEIVED' THEN 'تم استلام طلبك بنجاح.' ELSE NULL END,
  NULL,
  'نَسَق — المتجر الإلكتروني',
  NULL,
  order_row."createdAt"
FROM "StorefrontOrder" AS order_row
WHERE NOT EXISTS (
  SELECT 1 FROM "StorefrontOrderStatusHistory" AS history
  WHERE history."orderId" = order_row."id"
);
