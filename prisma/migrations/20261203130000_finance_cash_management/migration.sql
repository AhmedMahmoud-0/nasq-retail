ALTER TYPE "JournalEntrySourceType" ADD VALUE IF NOT EXISTS 'PURCHASE_PAYMENT';
ALTER TYPE "JournalEntrySourceType" ADD VALUE IF NOT EXISTS 'CASH_MOVEMENT';

CREATE TYPE "FinanceCashAccountType" AS ENUM ('CASH', 'BANK');
CREATE TYPE "CashMovementDirection" AS ENUM ('RECEIPT', 'PAYMENT');
CREATE TYPE "CashMovementSourceType" AS ENUM ('MANUAL', 'PURCHASE_PAYMENT');

CREATE TABLE "FinanceCashAccount" (
  "id" TEXT NOT NULL,
  "code" VARCHAR(20) NOT NULL,
  "name" VARCHAR(120) NOT NULL,
  "type" "FinanceCashAccountType" NOT NULL,
  "chartAccountId" TEXT NOT NULL,
  "bankName" VARCHAR(120),
  "accountHolder" VARCHAR(120),
  "accountReference" VARCHAR(40),
  "isDefault" BOOLEAN NOT NULL DEFAULT false,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "createdByUserId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "FinanceCashAccount_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "FinanceCashAccount_code_key" ON "FinanceCashAccount"("code");
CREATE UNIQUE INDEX "FinanceCashAccount_chartAccountId_key" ON "FinanceCashAccount"("chartAccountId");
CREATE INDEX "FinanceCashAccount_type_isActive_name_idx" ON "FinanceCashAccount"("type", "isActive", "name");
CREATE UNIQUE INDEX "FinanceCashAccount_one_default_per_type_idx" ON "FinanceCashAccount"("type") WHERE "isDefault" = true;
ALTER TABLE "FinanceCashAccount" ADD CONSTRAINT "FinanceCashAccount_chartAccountId_fkey" FOREIGN KEY ("chartAccountId") REFERENCES "ChartAccount"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "FinanceCashAccount" ADD CONSTRAINT "FinanceCashAccount_createdByUserId_fkey" FOREIGN KEY ("createdByUserId") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "FinancePaymentMethod" (
  "id" TEXT NOT NULL,
  "code" VARCHAR(32) NOT NULL,
  "name" VARCHAR(80) NOT NULL,
  "requiresReference" BOOLEAN NOT NULL DEFAULT false,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "FinancePaymentMethod_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "FinancePaymentMethod_code_key" ON "FinancePaymentMethod"("code");
CREATE INDEX "FinancePaymentMethod_isActive_code_idx" ON "FinancePaymentMethod"("isActive", "code");

CREATE TABLE "CashMovement" (
  "id" TEXT NOT NULL,
  "number" VARCHAR(30) NOT NULL,
  "direction" "CashMovementDirection" NOT NULL,
  "sourceType" "CashMovementSourceType" NOT NULL DEFAULT 'MANUAL',
  "sourceId" VARCHAR(128),
  "financeCashAccountId" TEXT NOT NULL,
  "paymentMethodId" TEXT NOT NULL,
  "counterAccountId" TEXT,
  "purchasePaymentId" TEXT,
  "purchaseInvoiceId" TEXT,
  "supplierId" TEXT,
  "journalEntryId" TEXT NOT NULL,
  "amount" DECIMAL(12,2) NOT NULL,
  "currencyCode" VARCHAR(3) NOT NULL,
  "reference" VARCHAR(120),
  "notes" VARCHAR(500),
  "occurredAt" TIMESTAMP(3) NOT NULL,
  "actorUserId" TEXT,
  "actorName" VARCHAR(120) NOT NULL,
  "actorEmail" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CashMovement_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "CashMovement_number_key" ON "CashMovement"("number");
CREATE UNIQUE INDEX "CashMovement_sourceId_key" ON "CashMovement"("sourceId");
CREATE UNIQUE INDEX "CashMovement_purchasePaymentId_key" ON "CashMovement"("purchasePaymentId");
CREATE UNIQUE INDEX "CashMovement_journalEntryId_key" ON "CashMovement"("journalEntryId");
CREATE INDEX "CashMovement_direction_occurredAt_idx" ON "CashMovement"("direction", "occurredAt");
CREATE INDEX "CashMovement_financeCashAccountId_occurredAt_idx" ON "CashMovement"("financeCashAccountId", "occurredAt");
CREATE INDEX "CashMovement_purchaseInvoiceId_occurredAt_idx" ON "CashMovement"("purchaseInvoiceId", "occurredAt");
CREATE INDEX "CashMovement_supplierId_occurredAt_idx" ON "CashMovement"("supplierId", "occurredAt");
CREATE INDEX "CashMovement_sourceType_sourceId_idx" ON "CashMovement"("sourceType", "sourceId");
ALTER TABLE "CashMovement" ADD CONSTRAINT "CashMovement_financeCashAccountId_fkey" FOREIGN KEY ("financeCashAccountId") REFERENCES "FinanceCashAccount"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "CashMovement" ADD CONSTRAINT "CashMovement_paymentMethodId_fkey" FOREIGN KEY ("paymentMethodId") REFERENCES "FinancePaymentMethod"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "CashMovement" ADD CONSTRAINT "CashMovement_counterAccountId_fkey" FOREIGN KEY ("counterAccountId") REFERENCES "ChartAccount"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "CashMovement" ADD CONSTRAINT "CashMovement_purchasePaymentId_fkey" FOREIGN KEY ("purchasePaymentId") REFERENCES "PurchasePayment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "CashMovement" ADD CONSTRAINT "CashMovement_purchaseInvoiceId_fkey" FOREIGN KEY ("purchaseInvoiceId") REFERENCES "PurchaseInvoice"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "CashMovement" ADD CONSTRAINT "CashMovement_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "Supplier"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "CashMovement" ADD CONSTRAINT "CashMovement_journalEntryId_fkey" FOREIGN KEY ("journalEntryId") REFERENCES "JournalEntry"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "CashMovement" ADD CONSTRAINT "CashMovement_actorUserId_fkey" FOREIGN KEY ("actorUserId") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "PurchasePayment" ALTER COLUMN "method" TYPE VARCHAR(32) USING "method"::TEXT;

-- Seed the core payment methods and the mapped default cash and bank accounts.
INSERT INTO "FinancePaymentMethod" ("id", "code", "name", "requiresReference", "isActive", "updatedAt") VALUES
  ('pay-method-cash', 'CASH', 'نقدي', false, true, CURRENT_TIMESTAMP),
  ('pay-method-bank-transfer', 'BANK_TRANSFER', 'تحويل بنكي', true, true, CURRENT_TIMESTAMP),
  ('pay-method-card', 'CARD', 'بطاقة', true, true, CURRENT_TIMESTAMP),
  ('pay-method-other', 'OTHER', 'أخرى', false, true, CURRENT_TIMESTAMP)
ON CONFLICT ("code") DO NOTHING;

INSERT INTO "FinanceCashAccount" ("id", "code", "name", "type", "chartAccountId", "isDefault", "isActive", "updatedAt")
SELECT 'finance-cash-main', 'CASH-001', 'الخزينة الرئيسية', 'CASH', m."chartAccountId", true, true, CURRENT_TIMESTAMP
FROM "AccountSystemMapping" m JOIN "ChartAccount" a ON a."id" = m."chartAccountId"
WHERE m."key" = 'CASH' AND a."isActive" = true AND a."isGroup" = false
ON CONFLICT ("code") DO NOTHING;

INSERT INTO "FinanceCashAccount" ("id", "code", "name", "type", "chartAccountId", "isDefault", "isActive", "updatedAt")
SELECT 'finance-bank-main', 'BANK-001', 'الحساب البنكي الرئيسي', 'BANK', m."chartAccountId", true, true, CURRENT_TIMESTAMP
FROM "AccountSystemMapping" m JOIN "ChartAccount" a ON a."id" = m."chartAccountId"
WHERE m."key" = 'BANK' AND a."isActive" = true AND a."isGroup" = false
ON CONFLICT ("code") DO NOTHING;
