CREATE TYPE "SupplierLedgerEntryType" AS ENUM ('INVOICE', 'PAYMENT');

CREATE TABLE "Supplier" (
  "id" TEXT NOT NULL,
  "code" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "contactPerson" TEXT,
  "phone" TEXT,
  "email" TEXT,
  "address" TEXT,
  "notes" TEXT,
  "isActive" BOOLEAN NOT NULL DEFAULT TRUE,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "Supplier_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "SupplierLedgerEntry" (
  "id" TEXT NOT NULL,
  "supplierId" TEXT NOT NULL,
  "entryType" "SupplierLedgerEntryType" NOT NULL,
  "amount" DECIMAL(12,2) NOT NULL,
  "reference" TEXT NOT NULL,
  "note" TEXT,
  "sourceType" TEXT,
  "sourceId" TEXT,
  "occurredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "SupplierLedgerEntry_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "SupplierLedgerEntry_amount_positive_check" CHECK ("amount" > 0)
);

CREATE UNIQUE INDEX "Supplier_code_key" ON "Supplier"("code");
CREATE INDEX "Supplier_isActive_name_idx" ON "Supplier"("isActive", "name");
CREATE INDEX "Supplier_name_idx" ON "Supplier"("name");
CREATE UNIQUE INDEX "SupplierLedgerEntry_sourceType_sourceId_key" ON "SupplierLedgerEntry"("sourceType", "sourceId");
CREATE INDEX "SupplierLedgerEntry_supplierId_occurredAt_createdAt_idx" ON "SupplierLedgerEntry"("supplierId", "occurredAt", "createdAt");
CREATE INDEX "SupplierLedgerEntry_supplierId_entryType_occurredAt_idx" ON "SupplierLedgerEntry"("supplierId", "entryType", "occurredAt");

ALTER TABLE "SupplierLedgerEntry"
ADD CONSTRAINT "SupplierLedgerEntry_supplierId_fkey"
FOREIGN KEY ("supplierId") REFERENCES "Supplier"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

INSERT INTO "Permission" ("id", "key", "name", "group", "description", "updatedAt") VALUES
('perm_suppliers_view', 'suppliers.view', 'عرض الموردين وسجلاتهم', 'suppliers', 'عرض بيانات الموردين وسجل الفواتير والمدفوعات والرصيد.', CURRENT_TIMESTAMP),
('perm_suppliers_manage', 'suppliers.manage', 'إدارة بيانات الموردين', 'suppliers', 'إضافة الموردين وتعديل بيانات التواصل وحالتهم.', CURRENT_TIMESTAMP);

INSERT INTO "RolePermission" ("roleId", "permissionId") VALUES
('role_admin', 'perm_suppliers_view'),
('role_admin', 'perm_suppliers_manage');

ALTER TABLE "SupplierLedgerEntry"
ADD CONSTRAINT "SupplierLedgerEntry_source_reference_pair_check"
CHECK (("sourceType" IS NULL AND "sourceId" IS NULL) OR ("sourceType" IS NOT NULL AND "sourceId" IS NOT NULL));

-- Supplier account entries are immutable. Corrections must be posted as new compensating entries.
CREATE OR REPLACE FUNCTION prevent_supplier_ledger_entry_mutation()
RETURNS TRIGGER AS $$
BEGIN
    RAISE EXCEPTION 'SupplierLedgerEntry is append-only; post a compensating entry.'
      USING ERRCODE = '55000';
    RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "SupplierLedgerEntry_prevent_update_delete"
BEFORE UPDATE OR DELETE ON "SupplierLedgerEntry"
FOR EACH ROW EXECUTE FUNCTION prevent_supplier_ledger_entry_mutation();
