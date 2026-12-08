ALTER TYPE "JournalEntrySourceType" ADD VALUE IF NOT EXISTS 'EXPENSE';
ALTER TYPE "CashMovementSourceType" ADD VALUE IF NOT EXISTS 'EXPENSE_PAYMENT';

CREATE TABLE "ExpenseCategory" (
  "id" TEXT NOT NULL,
  "code" VARCHAR(24) NOT NULL,
  "name" VARCHAR(120) NOT NULL,
  "chartAccountId" TEXT NOT NULL,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "ExpenseCategory_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ExpenseCategory_code_format_check" CHECK ("code" ~ '^[A-Z0-9][A-Z0-9_-]*$'),
  CONSTRAINT "ExpenseCategory_name_check" CHECK (length(btrim("name")) > 0)
);
CREATE UNIQUE INDEX "ExpenseCategory_code_key" ON "ExpenseCategory"("code");
CREATE UNIQUE INDEX "ExpenseCategory_chartAccountId_key" ON "ExpenseCategory"("chartAccountId");
CREATE INDEX "ExpenseCategory_isActive_name_idx" ON "ExpenseCategory"("isActive", "name");
ALTER TABLE "ExpenseCategory" ADD CONSTRAINT "ExpenseCategory_chartAccountId_fkey"
  FOREIGN KEY ("chartAccountId") REFERENCES "ChartAccount"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "Expense" (
  "id" TEXT NOT NULL,
  "number" VARCHAR(30) NOT NULL,
  "categoryId" TEXT NOT NULL,
  "categoryCodeSnapshot" VARCHAR(24) NOT NULL,
  "categoryNameSnapshot" VARCHAR(120) NOT NULL,
  "financeCashAccountId" TEXT NOT NULL,
  "paymentMethodId" TEXT NOT NULL,
  "amount" DECIMAL(12,2) NOT NULL,
  "currencyCode" VARCHAR(3) NOT NULL,
  "reference" VARCHAR(120),
  "notes" VARCHAR(500),
  "occurredAt" TIMESTAMP(3) NOT NULL,
  "attachmentData" BYTEA,
  "attachmentMimeType" VARCHAR(80),
  "attachmentFileName" VARCHAR(180),
  "attachmentSizeBytes" INTEGER,
  "actorUserId" TEXT,
  "actorName" VARCHAR(120) NOT NULL,
  "actorEmail" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Expense_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "Expense_amount_positive_check" CHECK ("amount" > 0),
  CONSTRAINT "Expense_currency_format_check" CHECK ("currencyCode" ~ '^[A-Z]{3}$'),
  CONSTRAINT "Expense_attachment_integrity_check" CHECK (
    ("attachmentData" IS NULL AND "attachmentMimeType" IS NULL AND "attachmentFileName" IS NULL AND "attachmentSizeBytes" IS NULL)
    OR
    ("attachmentData" IS NOT NULL
      AND "attachmentMimeType" IS NOT NULL
      AND "attachmentMimeType" IN ('application/pdf', 'image/jpeg', 'image/png', 'image/webp')
      AND "attachmentFileName" IS NOT NULL
      AND length(btrim("attachmentFileName")) > 0
      AND "attachmentSizeBytes" IS NOT NULL
      AND "attachmentSizeBytes" = octet_length("attachmentData")
      AND "attachmentSizeBytes" BETWEEN 1 AND 5242880)
  )
);
CREATE UNIQUE INDEX "Expense_number_key" ON "Expense"("number");
CREATE INDEX "Expense_categoryId_occurredAt_idx" ON "Expense"("categoryId", "occurredAt");
CREATE INDEX "Expense_financeCashAccountId_occurredAt_idx" ON "Expense"("financeCashAccountId", "occurredAt");
CREATE INDEX "Expense_occurredAt_createdAt_idx" ON "Expense"("occurredAt", "createdAt");
ALTER TABLE "Expense" ADD CONSTRAINT "Expense_categoryId_fkey"
  FOREIGN KEY ("categoryId") REFERENCES "ExpenseCategory"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Expense" ADD CONSTRAINT "Expense_financeCashAccountId_fkey"
  FOREIGN KEY ("financeCashAccountId") REFERENCES "FinanceCashAccount"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Expense" ADD CONSTRAINT "Expense_paymentMethodId_fkey"
  FOREIGN KEY ("paymentMethodId") REFERENCES "FinancePaymentMethod"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Expense" ADD CONSTRAINT "Expense_actorUserId_fkey"
  FOREIGN KEY ("actorUserId") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "CashMovement" ADD COLUMN "expenseId" TEXT;
CREATE UNIQUE INDEX "CashMovement_expenseId_key" ON "CashMovement"("expenseId");
ALTER TABLE "CashMovement"
  ADD CONSTRAINT "CashMovement_expenseId_fkey"
    FOREIGN KEY ("expenseId") REFERENCES "Expense"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "CashMovement_expense_source_check" CHECK (
    ("sourceType"::TEXT = 'EXPENSE_PAYMENT' AND "expenseId" IS NOT NULL
      AND "sourceId" IS NOT NULL AND "sourceId" = "expenseId" AND "direction" = 'PAYMENT')
    OR
    ("sourceType"::TEXT <> 'EXPENSE_PAYMENT' AND "expenseId" IS NULL)
  );
