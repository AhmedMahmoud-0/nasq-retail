CREATE TYPE "PosCashierSessionStatus" AS ENUM ('OPEN', 'CLOSED');
CREATE SEQUENCE "PosCashierSession_number_seq" START WITH 1 INCREMENT BY 1 NO MINVALUE NO MAXVALUE CACHE 1;

CREATE TABLE "PosCashierSession" (
  "id" TEXT NOT NULL,
  "number" VARCHAR(30) NOT NULL,
  "cashierUserId" TEXT NOT NULL,
  "closedByUserId" TEXT,
  "cashAccountId" TEXT NOT NULL,
  "status" "PosCashierSessionStatus" NOT NULL DEFAULT 'OPEN',
  "openingFloat" DECIMAL(12,2) NOT NULL,
  "expectedCash" DECIMAL(16,2),
  "countedCash" DECIMAL(16,2),
  "cashDifference" DECIMAL(16,2),
  "openingNotes" VARCHAR(500),
  "closingNotes" VARCHAR(500),
  "openedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "closedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "PosCashierSession_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "PosCashierSession_openingFloat_check" CHECK ("openingFloat" >= 0),
  CONSTRAINT "PosCashierSession_close_state_check" CHECK (
    ("status" = 'OPEN' AND "closedAt" IS NULL AND "closedByUserId" IS NULL AND "expectedCash" IS NULL AND "countedCash" IS NULL AND "cashDifference" IS NULL)
    OR
    ("status" = 'CLOSED' AND "closedAt" IS NOT NULL AND "closedByUserId" IS NOT NULL AND "expectedCash" IS NOT NULL AND "countedCash" IS NOT NULL AND "cashDifference" IS NOT NULL)
  ),
  CONSTRAINT "PosCashierSession_cash_values_check" CHECK (
    ("expectedCash" IS NULL OR "expectedCash" >= 0)
    AND ("countedCash" IS NULL OR "countedCash" >= 0)
    AND ("cashDifference" IS NULL OR "cashDifference" = "countedCash" - "expectedCash")
  )
);
CREATE UNIQUE INDEX "PosCashierSession_number_key" ON "PosCashierSession"("number");
CREATE UNIQUE INDEX "PosCashierSession_one_open_per_cashier" ON "PosCashierSession"("cashierUserId") WHERE "status" = 'OPEN';
CREATE INDEX "PosCashierSession_cashierUserId_status_openedAt_idx" ON "PosCashierSession"("cashierUserId", "status", "openedAt");
CREATE INDEX "PosCashierSession_cashAccountId_status_openedAt_idx" ON "PosCashierSession"("cashAccountId", "status", "openedAt");

ALTER TABLE "PosCashierSession" ADD CONSTRAINT "PosCashierSession_cashierUserId_fkey" FOREIGN KEY ("cashierUserId") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PosCashierSession" ADD CONSTRAINT "PosCashierSession_closedByUserId_fkey" FOREIGN KEY ("closedByUserId") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PosCashierSession" ADD CONSTRAINT "PosCashierSession_cashAccountId_fkey" FOREIGN KEY ("cashAccountId") REFERENCES "FinanceCashAccount"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "PosSale" ADD COLUMN "cashierSessionId" TEXT;
CREATE INDEX "PosSale_cashierSessionId_soldAt_idx" ON "PosSale"("cashierSessionId", "soldAt");
ALTER TABLE "PosSale" ADD CONSTRAINT "PosSale_cashierSessionId_fkey" FOREIGN KEY ("cashierSessionId") REFERENCES "PosCashierSession"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
