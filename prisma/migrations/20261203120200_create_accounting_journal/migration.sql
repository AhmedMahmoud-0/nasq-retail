-- Snapshot the accounting currency for new purchase invoices. Existing invoices remain NULL
-- because their original currency cannot be inferred reliably from current settings.
ALTER TABLE "PurchaseInvoice" ADD COLUMN "currencyCode" VARCHAR(3);
ALTER TABLE "PurchaseInvoice"
  ADD CONSTRAINT "PurchaseInvoice_currencyCode_check"
  CHECK ("currencyCode" IS NULL OR "currencyCode" ~ '^[A-Z]{3}$');

CREATE TYPE "JournalEntryStatus" AS ENUM ('DRAFT', 'POSTED', 'REVERSED');
CREATE TYPE "JournalEntrySourceType" AS ENUM ('MANUAL', 'OPENING_BALANCE', 'PURCHASE_INVOICE', 'PURCHASE_RECEIPT', 'REVERSAL');

CREATE SEQUENCE "JournalEntry_number_seq" START WITH 1 INCREMENT BY 1 NO MINVALUE NO MAXVALUE CACHE 1;

CREATE TABLE "JournalEntry" (
  "id" TEXT NOT NULL,
  "number" VARCHAR(30) NOT NULL,
  "entryDate" TIMESTAMP(3) NOT NULL,
  "description" VARCHAR(500) NOT NULL,
  "reference" VARCHAR(120),
  "status" "JournalEntryStatus" NOT NULL DEFAULT 'DRAFT',
  "sourceType" "JournalEntrySourceType" NOT NULL DEFAULT 'MANUAL',
  "sourceId" VARCHAR(128),
  "currencyCode" VARCHAR(3) NOT NULL,
  "totalDebit" DECIMAL(16,2) NOT NULL DEFAULT 0,
  "totalCredit" DECIMAL(16,2) NOT NULL DEFAULT 0,
  "createdByUserId" TEXT,
  "postedByUserId" TEXT,
  "postedAt" TIMESTAMP(3),
  "reversedByUserId" TEXT,
  "reversedAt" TIMESTAMP(3),
  "reversalOfId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "JournalEntry_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "JournalEntry_currency_check" CHECK ("currencyCode" ~ '^[A-Z]{3}$'),
  CONSTRAINT "JournalEntry_totals_check" CHECK ("totalDebit" >= 0 AND "totalCredit" >= 0),
  CONSTRAINT "JournalEntry_source_check" CHECK (("sourceType" = 'MANUAL' AND "sourceId" IS NULL) OR ("sourceType" <> 'MANUAL' AND "sourceId" IS NOT NULL)),
  CONSTRAINT "JournalEntry_reversal_source_check" CHECK (
    ("sourceType" = 'REVERSAL' AND "reversalOfId" IS NOT NULL AND "sourceId" = "reversalOfId" AND "status" = 'POSTED')
    OR ("sourceType" <> 'REVERSAL' AND "reversalOfId" IS NULL)
  ),
  CONSTRAINT "JournalEntry_posting_state_check" CHECK (
    ("status" = 'DRAFT' AND "postedAt" IS NULL AND "postedByUserId" IS NULL AND "reversedAt" IS NULL AND "reversedByUserId" IS NULL)
    OR ("status" = 'POSTED' AND "postedAt" IS NOT NULL AND "postedByUserId" IS NOT NULL AND "reversedAt" IS NULL AND "reversedByUserId" IS NULL AND "totalDebit" = "totalCredit" AND "totalDebit" > 0)
    OR ("status" = 'REVERSED' AND "sourceType" = 'MANUAL' AND "postedAt" IS NOT NULL AND "postedByUserId" IS NOT NULL AND "reversedAt" IS NOT NULL AND "reversedByUserId" IS NOT NULL AND "totalDebit" = "totalCredit" AND "totalDebit" > 0)
  )
);

CREATE UNIQUE INDEX "JournalEntry_number_key" ON "JournalEntry"("number");
CREATE UNIQUE INDEX "JournalEntry_sourceType_sourceId_key" ON "JournalEntry"("sourceType", "sourceId");
CREATE UNIQUE INDEX "JournalEntry_reversalOfId_key" ON "JournalEntry"("reversalOfId");
CREATE INDEX "JournalEntry_entryDate_createdAt_idx" ON "JournalEntry"("entryDate", "createdAt");
CREATE INDEX "JournalEntry_status_entryDate_idx" ON "JournalEntry"("status", "entryDate");

ALTER TABLE "JournalEntry"
  ADD CONSTRAINT "JournalEntry_createdByUserId_fkey" FOREIGN KEY ("createdByUserId") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "JournalEntry_postedByUserId_fkey" FOREIGN KEY ("postedByUserId") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "JournalEntry_reversedByUserId_fkey" FOREIGN KEY ("reversedByUserId") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "JournalEntry_reversalOfId_fkey" FOREIGN KEY ("reversalOfId") REFERENCES "JournalEntry"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "JournalEntryLine" (
  "id" TEXT NOT NULL,
  "journalEntryId" TEXT NOT NULL,
  "chartAccountId" TEXT NOT NULL,
  "lineOrder" INTEGER NOT NULL,
  "accountCodeSnapshot" VARCHAR(12) NOT NULL,
  "accountNameSnapshot" VARCHAR(120) NOT NULL,
  "debit" DECIMAL(16,2) NOT NULL DEFAULT 0,
  "credit" DECIMAL(16,2) NOT NULL DEFAULT 0,
  "description" VARCHAR(300),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "JournalEntryLine_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "JournalEntryLine_amount_check" CHECK (("debit" > 0 AND "credit" = 0) OR ("credit" > 0 AND "debit" = 0))
);
CREATE UNIQUE INDEX "JournalEntryLine_journalEntryId_lineOrder_key" ON "JournalEntryLine"("journalEntryId", "lineOrder");
CREATE INDEX "JournalEntryLine_chartAccountId_createdAt_idx" ON "JournalEntryLine"("chartAccountId", "createdAt");
ALTER TABLE "JournalEntryLine"
  ADD CONSTRAINT "JournalEntryLine_journalEntryId_fkey" FOREIGN KEY ("journalEntryId") REFERENCES "JournalEntry"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "JournalEntryLine_chartAccountId_fkey" FOREIGN KEY ("chartAccountId") REFERENCES "ChartAccount"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Preserve opening balances that were finalized before the accounting engine existed.
-- The opening-balance set already stores its currency, effective date, finalizer and immutable account lines.
INSERT INTO "JournalEntry" (
  "id", "number", "entryDate", "description", "reference", "status", "sourceType", "sourceId",
  "currencyCode", "totalDebit", "totalCredit", "createdByUserId", "postedByUserId", "postedAt", "createdAt", "updatedAt"
)
SELECT
  'je-opening-' || opening_set."id",
  'JE-' || LPAD(nextval('"JournalEntry_number_seq"')::TEXT, 8, '0'),
  opening_set."effectiveDate",
  'ترحيل الأرصدة الافتتاحية المعتمدة.',
  'OPENING-BALANCE',
  'POSTED',
  'OPENING_BALANCE',
  opening_set."id",
  opening_set."currencyCode",
  opening_totals."totalDebit",
  opening_totals."totalCredit",
  opening_set."finalizedByUserId",
  opening_set."finalizedByUserId",
  opening_set."finalizedAt",
  opening_set."finalizedAt",
  CURRENT_TIMESTAMP
FROM "OpeningBalanceSet" AS opening_set
JOIN (
  SELECT
    lines."openingBalanceSetId",
    SUM(lines."debit")::DECIMAL(16,2) AS "totalDebit",
    SUM(lines."credit")::DECIMAL(16,2) AS "totalCredit",
    COUNT(*) AS "lineCount",
    BOOL_AND((lines."debit" > 0 AND lines."credit" = 0) OR (lines."credit" > 0 AND lines."debit" = 0)) AS "allLinesValid"
  FROM "OpeningBalanceLine" AS lines
  GROUP BY lines."openingBalanceSetId"
) AS opening_totals ON opening_totals."openingBalanceSetId" = opening_set."id"
WHERE opening_set."status" = 'FINALIZED'
  AND opening_set."currencyCode" IS NOT NULL
  AND opening_set."finalizedByUserId" IS NOT NULL
  AND opening_set."finalizedAt" IS NOT NULL
  AND opening_totals."lineCount" >= 2
  AND opening_totals."allLinesValid" = TRUE
  AND opening_totals."totalDebit" > 0
  AND opening_totals."totalDebit" = opening_totals."totalCredit"
  AND opening_totals."totalDebit" = opening_set."totalDebit"
  AND opening_totals."totalCredit" = opening_set."totalCredit"
ON CONFLICT ("sourceType", "sourceId") DO NOTHING;

INSERT INTO "JournalEntryLine" (
  "id", "journalEntryId", "chartAccountId", "lineOrder", "accountCodeSnapshot", "accountNameSnapshot", "debit", "credit", "description"
)
SELECT
  'jel-opening-' || opening_line."id",
  journal."id",
  opening_line."chartAccountId",
  ROW_NUMBER() OVER (PARTITION BY journal."id" ORDER BY account."code", opening_line."id")::INTEGER,
  account."code",
  account."name",
  opening_line."debit",
  opening_line."credit",
  opening_line."note"
FROM "JournalEntry" AS journal
JOIN "OpeningBalanceLine" AS opening_line ON opening_line."openingBalanceSetId" = journal."sourceId"
JOIN "ChartAccount" AS account ON account."id" = opening_line."chartAccountId"
WHERE journal."sourceType" = 'OPENING_BALANCE'
  AND (opening_line."debit" > 0 OR opening_line."credit" > 0)
  AND NOT EXISTS (
    SELECT 1 FROM "JournalEntryLine" AS existing_line
    WHERE existing_line."journalEntryId" = journal."id"
  );
