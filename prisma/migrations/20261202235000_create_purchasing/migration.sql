CREATE TYPE "PurchaseInvoiceStatus" AS ENUM ('DRAFT', 'APPROVED', 'PARTIALLY_RECEIVED', 'RECEIVED');
CREATE TYPE "PurchasePaymentMethod" AS ENUM ('CASH', 'BANK_TRANSFER', 'CARD', 'OTHER');

CREATE TABLE "PurchaseInvoice" (
  "id" TEXT NOT NULL,
  "number" TEXT NOT NULL,
  "supplierInvoiceNumber" TEXT,
  "supplierId" TEXT NOT NULL,
  "warehouseId" TEXT NOT NULL,
  "status" "PurchaseInvoiceStatus" NOT NULL DEFAULT 'DRAFT',
  "invoiceDate" TIMESTAMP(3) NOT NULL,
  "notes" TEXT,
  "subtotal" DECIMAL(12,2) NOT NULL,
  "lineDiscountTotal" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "discountAmount" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "expensesAmount" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "total" DECIMAL(12,2) NOT NULL,
  "createdByUserId" TEXT,
  "creatorName" TEXT NOT NULL,
  "approvedByUserId" TEXT,
  "approverName" TEXT,
  "approvedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "PurchaseInvoice_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "PurchaseInvoice_amounts_nonnegative_check" CHECK (
    "subtotal" >= 0 AND "lineDiscountTotal" >= 0 AND "discountAmount" >= 0 AND "expensesAmount" >= 0 AND "total" > 0
  ),
  CONSTRAINT "PurchaseInvoice_discount_limit_check" CHECK ("lineDiscountTotal" + "discountAmount" <= "subtotal")
);

CREATE TABLE "PurchaseInvoiceItem" (
  "id" TEXT NOT NULL,
  "purchaseInvoiceId" TEXT NOT NULL,
  "variantId" TEXT NOT NULL,
  "productName" TEXT NOT NULL,
  "sku" TEXT NOT NULL,
  "quantity" DECIMAL(12,3) NOT NULL,
  "unitCost" DECIMAL(12,2) NOT NULL,
  "discountAmount" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "subtotal" DECIMAL(12,2) NOT NULL,
  "total" DECIMAL(12,2) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PurchaseInvoiceItem_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "PurchaseInvoiceItem_quantity_positive_check" CHECK ("quantity" > 0),
  CONSTRAINT "PurchaseInvoiceItem_amounts_check" CHECK (
    "unitCost" >= 0 AND "discountAmount" >= 0 AND "subtotal" >= 0 AND "total" >= 0 AND "discountAmount" <= "subtotal"
  )
);

CREATE TABLE "PurchaseReceipt" (
  "id" TEXT NOT NULL,
  "number" TEXT NOT NULL,
  "purchaseInvoiceId" TEXT NOT NULL,
  "warehouseId" TEXT NOT NULL,
  "notes" TEXT,
  "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "actorUserId" TEXT,
  "actorName" TEXT NOT NULL,
  "actorEmail" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PurchaseReceipt_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "PurchaseReceiptItem" (
  "id" TEXT NOT NULL,
  "receiptId" TEXT NOT NULL,
  "purchaseInvoiceItemId" TEXT NOT NULL,
  "variantId" TEXT NOT NULL,
  "productName" TEXT NOT NULL,
  "sku" TEXT NOT NULL,
  "quantity" DECIMAL(12,3) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PurchaseReceiptItem_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "PurchaseReceiptItem_quantity_positive_check" CHECK ("quantity" > 0)
);

CREATE TABLE "PurchasePayment" (
  "id" TEXT NOT NULL,
  "purchaseInvoiceId" TEXT NOT NULL,
  "supplierId" TEXT NOT NULL,
  "amount" DECIMAL(12,2) NOT NULL,
  "method" "PurchasePaymentMethod" NOT NULL,
  "reference" TEXT,
  "notes" TEXT,
  "paidAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "actorUserId" TEXT,
  "actorName" TEXT NOT NULL,
  "actorEmail" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PurchasePayment_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "PurchasePayment_amount_positive_check" CHECK ("amount" > 0)
);

CREATE UNIQUE INDEX "PurchaseInvoice_number_key" ON "PurchaseInvoice"("number");
CREATE UNIQUE INDEX "PurchaseInvoice_supplierId_supplierInvoiceNumber_key" ON "PurchaseInvoice"("supplierId", "supplierInvoiceNumber");
CREATE INDEX "PurchaseInvoice_supplierId_invoiceDate_idx" ON "PurchaseInvoice"("supplierId", "invoiceDate");
CREATE INDEX "PurchaseInvoice_status_invoiceDate_idx" ON "PurchaseInvoice"("status", "invoiceDate");
CREATE INDEX "PurchaseInvoice_warehouseId_invoiceDate_idx" ON "PurchaseInvoice"("warehouseId", "invoiceDate");
CREATE INDEX "PurchaseInvoiceItem_purchaseInvoiceId_idx" ON "PurchaseInvoiceItem"("purchaseInvoiceId");
CREATE INDEX "PurchaseInvoiceItem_variantId_idx" ON "PurchaseInvoiceItem"("variantId");
CREATE UNIQUE INDEX "PurchaseReceipt_number_key" ON "PurchaseReceipt"("number");
CREATE INDEX "PurchaseReceipt_purchaseInvoiceId_receivedAt_idx" ON "PurchaseReceipt"("purchaseInvoiceId", "receivedAt");
CREATE INDEX "PurchaseReceipt_warehouseId_receivedAt_idx" ON "PurchaseReceipt"("warehouseId", "receivedAt");
CREATE UNIQUE INDEX "PurchaseReceiptItem_receiptId_purchaseInvoiceItemId_key" ON "PurchaseReceiptItem"("receiptId", "purchaseInvoiceItemId");
CREATE INDEX "PurchaseReceiptItem_purchaseInvoiceItemId_createdAt_idx" ON "PurchaseReceiptItem"("purchaseInvoiceItemId", "createdAt");
CREATE INDEX "PurchaseReceiptItem_variantId_createdAt_idx" ON "PurchaseReceiptItem"("variantId", "createdAt");
CREATE INDEX "PurchasePayment_purchaseInvoiceId_paidAt_idx" ON "PurchasePayment"("purchaseInvoiceId", "paidAt");
CREATE INDEX "PurchasePayment_supplierId_paidAt_idx" ON "PurchasePayment"("supplierId", "paidAt");

ALTER TABLE "PurchaseInvoice" ADD CONSTRAINT "PurchaseInvoice_supplierId_fkey"
FOREIGN KEY ("supplierId") REFERENCES "Supplier"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PurchaseInvoice" ADD CONSTRAINT "PurchaseInvoice_warehouseId_fkey"
FOREIGN KEY ("warehouseId") REFERENCES "Warehouse"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PurchaseInvoice" ADD CONSTRAINT "PurchaseInvoice_createdByUserId_fkey"
FOREIGN KEY ("createdByUserId") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PurchaseInvoice" ADD CONSTRAINT "PurchaseInvoice_approvedByUserId_fkey"
FOREIGN KEY ("approvedByUserId") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PurchaseInvoiceItem" ADD CONSTRAINT "PurchaseInvoiceItem_purchaseInvoiceId_fkey"
FOREIGN KEY ("purchaseInvoiceId") REFERENCES "PurchaseInvoice"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PurchaseInvoiceItem" ADD CONSTRAINT "PurchaseInvoiceItem_variantId_fkey"
FOREIGN KEY ("variantId") REFERENCES "ProductVariant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PurchaseReceipt" ADD CONSTRAINT "PurchaseReceipt_purchaseInvoiceId_fkey"
FOREIGN KEY ("purchaseInvoiceId") REFERENCES "PurchaseInvoice"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PurchaseReceipt" ADD CONSTRAINT "PurchaseReceipt_warehouseId_fkey"
FOREIGN KEY ("warehouseId") REFERENCES "Warehouse"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PurchaseReceipt" ADD CONSTRAINT "PurchaseReceipt_actorUserId_fkey"
FOREIGN KEY ("actorUserId") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PurchaseReceiptItem" ADD CONSTRAINT "PurchaseReceiptItem_receiptId_fkey"
FOREIGN KEY ("receiptId") REFERENCES "PurchaseReceipt"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PurchaseReceiptItem" ADD CONSTRAINT "PurchaseReceiptItem_purchaseInvoiceItemId_fkey"
FOREIGN KEY ("purchaseInvoiceItemId") REFERENCES "PurchaseInvoiceItem"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PurchaseReceiptItem" ADD CONSTRAINT "PurchaseReceiptItem_variantId_fkey"
FOREIGN KEY ("variantId") REFERENCES "ProductVariant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PurchasePayment" ADD CONSTRAINT "PurchasePayment_purchaseInvoiceId_fkey"
FOREIGN KEY ("purchaseInvoiceId") REFERENCES "PurchaseInvoice"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PurchasePayment" ADD CONSTRAINT "PurchasePayment_supplierId_fkey"
FOREIGN KEY ("supplierId") REFERENCES "Supplier"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PurchasePayment" ADD CONSTRAINT "PurchasePayment_actorUserId_fkey"
FOREIGN KEY ("actorUserId") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "SupplierLedgerEntry" ADD COLUMN "purchaseInvoiceId" TEXT;
ALTER TABLE "SupplierLedgerEntry" ADD COLUMN "purchasePaymentId" TEXT;
CREATE UNIQUE INDEX "SupplierLedgerEntry_purchaseInvoiceId_key" ON "SupplierLedgerEntry"("purchaseInvoiceId");
CREATE UNIQUE INDEX "SupplierLedgerEntry_purchasePaymentId_key" ON "SupplierLedgerEntry"("purchasePaymentId");
ALTER TABLE "SupplierLedgerEntry" ADD CONSTRAINT "SupplierLedgerEntry_purchaseInvoiceId_fkey"
FOREIGN KEY ("purchaseInvoiceId") REFERENCES "PurchaseInvoice"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "SupplierLedgerEntry" ADD CONSTRAINT "SupplierLedgerEntry_purchasePaymentId_fkey"
FOREIGN KEY ("purchasePaymentId") REFERENCES "PurchasePayment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Once approved, invoice commercial data is immutable; only the receipt lifecycle may advance.
CREATE OR REPLACE FUNCTION enforce_purchase_invoice_lifecycle()
RETURNS TRIGGER AS $$
BEGIN
  IF OLD."status" <> 'DRAFT' AND (
    NEW."number" IS DISTINCT FROM OLD."number" OR
    NEW."supplierInvoiceNumber" IS DISTINCT FROM OLD."supplierInvoiceNumber" OR
    NEW."supplierId" IS DISTINCT FROM OLD."supplierId" OR
    NEW."warehouseId" IS DISTINCT FROM OLD."warehouseId" OR
    NEW."invoiceDate" IS DISTINCT FROM OLD."invoiceDate" OR
    NEW."notes" IS DISTINCT FROM OLD."notes" OR
    NEW."subtotal" IS DISTINCT FROM OLD."subtotal" OR
    NEW."lineDiscountTotal" IS DISTINCT FROM OLD."lineDiscountTotal" OR
    NEW."discountAmount" IS DISTINCT FROM OLD."discountAmount" OR
    NEW."expensesAmount" IS DISTINCT FROM OLD."expensesAmount" OR
    NEW."total" IS DISTINCT FROM OLD."total" OR
    NEW."createdByUserId" IS DISTINCT FROM OLD."createdByUserId" OR
    NEW."creatorName" IS DISTINCT FROM OLD."creatorName" OR
    NEW."approvedByUserId" IS DISTINCT FROM OLD."approvedByUserId" OR
    NEW."approverName" IS DISTINCT FROM OLD."approverName" OR
    NEW."approvedAt" IS DISTINCT FROM OLD."approvedAt"
  ) THEN
    RAISE EXCEPTION 'Approved purchase invoice data is immutable.' USING ERRCODE = '55000';
  END IF;

  IF OLD."status" = 'DRAFT' AND NEW."status" NOT IN ('DRAFT', 'APPROVED') THEN
    RAISE EXCEPTION 'Invalid purchase invoice status transition.' USING ERRCODE = '55000';
  ELSIF OLD."status" = 'APPROVED' AND NEW."status" NOT IN ('APPROVED', 'PARTIALLY_RECEIVED', 'RECEIVED') THEN
    RAISE EXCEPTION 'Invalid purchase invoice status transition.' USING ERRCODE = '55000';
  ELSIF OLD."status" = 'PARTIALLY_RECEIVED' AND NEW."status" NOT IN ('PARTIALLY_RECEIVED', 'RECEIVED') THEN
    RAISE EXCEPTION 'Invalid purchase invoice status transition.' USING ERRCODE = '55000';
  ELSIF OLD."status" = 'RECEIVED' AND NEW."status" <> 'RECEIVED' THEN
    RAISE EXCEPTION 'Received purchase invoices cannot be reopened.' USING ERRCODE = '55000';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER "PurchaseInvoice_enforce_lifecycle"
BEFORE UPDATE ON "PurchaseInvoice"
FOR EACH ROW EXECUTE FUNCTION enforce_purchase_invoice_lifecycle();

-- Invoice lines are editable only while the parent invoice is a draft.
CREATE OR REPLACE FUNCTION prevent_approved_purchase_invoice_item_mutation()
RETURNS TRIGGER AS $$
DECLARE
  invoice_status "PurchaseInvoiceStatus";
BEGIN
  SELECT "status" INTO invoice_status FROM "PurchaseInvoice"
  WHERE "id" = COALESCE(OLD."purchaseInvoiceId", NEW."purchaseInvoiceId");
  IF invoice_status <> 'DRAFT' THEN
    RAISE EXCEPTION 'Approved purchase invoice items are immutable.' USING ERRCODE = '55000';
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER "PurchaseInvoiceItem_prevent_approved_mutation"
BEFORE UPDATE OR DELETE ON "PurchaseInvoiceItem"
FOR EACH ROW EXECUTE FUNCTION prevent_approved_purchase_invoice_item_mutation();

-- Receipt and payment history is append-only; corrections are posted as new transactions.
CREATE OR REPLACE FUNCTION prevent_purchase_history_mutation()
RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION 'Purchase history is append-only.' USING ERRCODE = '55000';
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER "PurchaseReceipt_prevent_update_delete"
BEFORE UPDATE OR DELETE ON "PurchaseReceipt"
FOR EACH ROW EXECUTE FUNCTION prevent_purchase_history_mutation();
CREATE TRIGGER "PurchaseReceiptItem_prevent_update_delete"
BEFORE UPDATE OR DELETE ON "PurchaseReceiptItem"
FOR EACH ROW EXECUTE FUNCTION prevent_purchase_history_mutation();
CREATE TRIGGER "PurchasePayment_prevent_update_delete"
BEFORE UPDATE OR DELETE ON "PurchasePayment"
FOR EACH ROW EXECUTE FUNCTION prevent_purchase_history_mutation();

INSERT INTO "Permission" ("id", "key", "name", "group", "description", "updatedAt") VALUES
('perm_purchasing_view', 'purchasing.view', 'عرض المشتريات', 'purchasing', 'عرض فواتير الشراء وسجلات الاستلام والمدفوعات.', CURRENT_TIMESTAMP),
('perm_purchasing_manage', 'purchasing.manage', 'إدارة المشتريات', 'purchasing', 'إنشاء واعتماد فواتير الشراء واستلام البضاعة وتسجيل المدفوعات.', CURRENT_TIMESTAMP)
ON CONFLICT ("key") DO UPDATE SET
  "name" = EXCLUDED."name", "group" = EXCLUDED."group", "description" = EXCLUDED."description";

INSERT INTO "RolePermission" ("roleId", "permissionId") VALUES
('role_admin', 'perm_purchasing_view'),
('role_admin', 'perm_purchasing_manage')
ON CONFLICT DO NOTHING;
