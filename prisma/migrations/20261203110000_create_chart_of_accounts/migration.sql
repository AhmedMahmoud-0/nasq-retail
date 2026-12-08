CREATE TYPE "ChartAccountType" AS ENUM ('ASSET', 'LIABILITY', 'EQUITY', 'REVENUE', 'EXPENSE');
CREATE TYPE "AccountNormalSide" AS ENUM ('DEBIT', 'CREDIT');
CREATE TYPE "AccountSystemKey" AS ENUM ('CASH', 'BANK', 'INVENTORY', 'SALES', 'SUPPLIERS');
CREATE TYPE "OpeningBalanceStatus" AS ENUM ('DRAFT', 'FINALIZED');

CREATE TABLE "ChartAccount" (
  "id" TEXT NOT NULL,
  "code" VARCHAR(12) NOT NULL,
  "name" VARCHAR(120) NOT NULL,
  "type" "ChartAccountType" NOT NULL,
  "normalSide" "AccountNormalSide" NOT NULL,
  "parentId" TEXT,
  "isGroup" BOOLEAN NOT NULL DEFAULT FALSE,
  "isSystem" BOOLEAN NOT NULL DEFAULT FALSE,
  "isActive" BOOLEAN NOT NULL DEFAULT TRUE,
  "description" VARCHAR(500),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ChartAccount_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ChartAccount_code_format_check" CHECK ("code" ~ '^[0-9]{3,12}$')
);
CREATE UNIQUE INDEX "ChartAccount_code_key" ON "ChartAccount"("code");
CREATE INDEX "ChartAccount_type_isActive_code_idx" ON "ChartAccount"("type", "isActive", "code");
CREATE INDEX "ChartAccount_parentId_code_idx" ON "ChartAccount"("parentId", "code");
ALTER TABLE "ChartAccount" ADD CONSTRAINT "ChartAccount_parentId_fkey"
  FOREIGN KEY ("parentId") REFERENCES "ChartAccount"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "AccountSystemMapping" (
  "key" "AccountSystemKey" NOT NULL,
  "chartAccountId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "AccountSystemMapping_pkey" PRIMARY KEY ("key"),
  CONSTRAINT "AccountSystemMapping_chartAccountId_key" UNIQUE ("chartAccountId")
);
ALTER TABLE "AccountSystemMapping" ADD CONSTRAINT "AccountSystemMapping_chartAccountId_fkey"
  FOREIGN KEY ("chartAccountId") REFERENCES "ChartAccount"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "OpeningBalanceSet" (
  "id" TEXT NOT NULL DEFAULT 'initial',
  "effectiveDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "currencyCode" VARCHAR(3),
  "status" "OpeningBalanceStatus" NOT NULL DEFAULT 'DRAFT',
  "totalDebit" DECIMAL(16,2) NOT NULL DEFAULT 0,
  "totalCredit" DECIMAL(16,2) NOT NULL DEFAULT 0,
  "finalizedAt" TIMESTAMP(3),
  "finalizedByUserId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "OpeningBalanceSet_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "OpeningBalanceSet_currency_format_check" CHECK ("currencyCode" IS NULL OR "currencyCode" ~ '^[A-Z]{3}$'),
  CONSTRAINT "OpeningBalanceSet_totals_nonnegative_check" CHECK ("totalDebit" >= 0 AND "totalCredit" >= 0),
  CONSTRAINT "OpeningBalanceSet_finalization_check" CHECK (("status" = 'DRAFT' AND "finalizedAt" IS NULL AND "finalizedByUserId" IS NULL) OR ("status" = 'FINALIZED' AND "finalizedAt" IS NOT NULL AND "finalizedByUserId" IS NOT NULL))
);
ALTER TABLE "OpeningBalanceSet" ADD CONSTRAINT "OpeningBalanceSet_finalizedByUserId_fkey"
  FOREIGN KEY ("finalizedByUserId") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "OpeningBalanceLine" (
  "id" TEXT NOT NULL,
  "openingBalanceSetId" TEXT NOT NULL,
  "chartAccountId" TEXT NOT NULL,
  "debit" DECIMAL(16,2) NOT NULL DEFAULT 0,
  "credit" DECIMAL(16,2) NOT NULL DEFAULT 0,
  "note" VARCHAR(500),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "OpeningBalanceLine_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "OpeningBalanceLine_amounts_check" CHECK ("debit" >= 0 AND "credit" >= 0 AND NOT ("debit" > 0 AND "credit" > 0))
);
CREATE UNIQUE INDEX "OpeningBalanceLine_openingBalanceSetId_chartAccountId_key" ON "OpeningBalanceLine"("openingBalanceSetId", "chartAccountId");
CREATE INDEX "OpeningBalanceLine_chartAccountId_idx" ON "OpeningBalanceLine"("chartAccountId");
ALTER TABLE "OpeningBalanceLine" ADD CONSTRAINT "OpeningBalanceLine_openingBalanceSetId_fkey"
  FOREIGN KEY ("openingBalanceSetId") REFERENCES "OpeningBalanceSet"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "OpeningBalanceLine" ADD CONSTRAINT "OpeningBalanceLine_chartAccountId_fkey"
  FOREIGN KEY ("chartAccountId") REFERENCES "ChartAccount"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Built-in account hierarchy. These records are protected system accounts, not editable by end users.
INSERT INTO "ChartAccount" ("id", "code", "name", "type", "normalSide", "parentId", "isGroup", "isSystem", "isActive", "createdAt", "updatedAt") VALUES
('coa-1000', '1000', 'الأصول', 'ASSET', 'DEBIT', NULL, TRUE, TRUE, TRUE, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
('coa-1100', '1100', 'الأصول المتداولة', 'ASSET', 'DEBIT', 'coa-1000', TRUE, TRUE, TRUE, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
('coa-1110', '1110', 'الخزينة النقدية', 'ASSET', 'DEBIT', 'coa-1100', FALSE, TRUE, TRUE, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
('coa-1120', '1120', 'حسابات البنوك', 'ASSET', 'DEBIT', 'coa-1100', FALSE, TRUE, TRUE, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
('coa-1200', '1200', 'مخزون البضائع', 'ASSET', 'DEBIT', 'coa-1100', FALSE, TRUE, TRUE, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
('coa-1300', '1300', 'حسابات العملاء', 'ASSET', 'DEBIT', 'coa-1100', FALSE, TRUE, TRUE, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
('coa-2000', '2000', 'الخصوم', 'LIABILITY', 'CREDIT', NULL, TRUE, TRUE, TRUE, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
('coa-2100', '2100', 'حسابات الموردين', 'LIABILITY', 'CREDIT', 'coa-2000', FALSE, TRUE, TRUE, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
('coa-3000', '3000', 'حقوق الملكية', 'EQUITY', 'CREDIT', NULL, TRUE, TRUE, TRUE, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
('coa-3100', '3100', 'رأس المال', 'EQUITY', 'CREDIT', 'coa-3000', FALSE, TRUE, TRUE, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
('coa-3200', '3200', 'الأرباح المحتجزة', 'EQUITY', 'CREDIT', 'coa-3000', FALSE, TRUE, TRUE, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
('coa-4000', '4000', 'الإيرادات', 'REVENUE', 'CREDIT', NULL, TRUE, TRUE, TRUE, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
('coa-4100', '4100', 'إيرادات المبيعات', 'REVENUE', 'CREDIT', 'coa-4000', FALSE, TRUE, TRUE, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
('coa-5000', '5000', 'المصروفات', 'EXPENSE', 'DEBIT', NULL, TRUE, TRUE, TRUE, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
('coa-5100', '5100', 'تكلفة البضاعة المباعة', 'EXPENSE', 'DEBIT', 'coa-5000', FALSE, TRUE, TRUE, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
('coa-5200', '5200', 'المصروفات التشغيلية', 'EXPENSE', 'DEBIT', 'coa-5000', FALSE, TRUE, TRUE, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);

INSERT INTO "AccountSystemMapping" ("key", "chartAccountId") VALUES
('CASH', 'coa-1110'),
('BANK', 'coa-1120'),
('INVENTORY', 'coa-1200'),
('SALES', 'coa-4100'),
('SUPPLIERS', 'coa-2100');

INSERT INTO "OpeningBalanceSet" ("id", "effectiveDate", "currencyCode", "status", "totalDebit", "totalCredit", "createdAt", "updatedAt")
VALUES ('initial', CURRENT_TIMESTAMP, (SELECT "currencyCode" FROM "StoreSettings" WHERE "id" = 'default'), 'DRAFT', 0, 0, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);
