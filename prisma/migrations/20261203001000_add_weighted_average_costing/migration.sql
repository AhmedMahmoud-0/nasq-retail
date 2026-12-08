ALTER TABLE "InventoryBalance"
  ADD COLUMN "movingAverageUnitCost" DECIMAL(14,4);

ALTER TABLE "StockMovement"
  ADD COLUMN "unitCost" DECIMAL(14,4),
  ADD COLUMN "totalCost" DECIMAL(14,2);

ALTER TABLE "PurchaseInvoiceItem"
  ADD COLUMN "landedUnitCost" DECIMAL(14,4);

ALTER TABLE "PurchaseReceiptItem"
  ADD COLUMN "unitCostAtReceipt" DECIMAL(14,4);

ALTER TABLE "InventoryBalance"
  ADD CONSTRAINT "InventoryBalance_movingAverageUnitCost_nonnegative_check"
  CHECK ("movingAverageUnitCost" IS NULL OR "movingAverageUnitCost" >= 0);

ALTER TABLE "StockMovement"
  ADD CONSTRAINT "StockMovement_unitCost_nonnegative_check"
    CHECK ("unitCost" IS NULL OR "unitCost" >= 0),
  ADD CONSTRAINT "StockMovement_totalCost_nonnegative_check"
    CHECK ("totalCost" IS NULL OR "totalCost" >= 0);

ALTER TABLE "PurchaseInvoiceItem"
  ADD CONSTRAINT "PurchaseInvoiceItem_landedUnitCost_nonnegative_check"
  CHECK ("landedUnitCost" IS NULL OR "landedUnitCost" >= 0);

ALTER TABLE "PurchaseReceiptItem"
  ADD CONSTRAINT "PurchaseReceiptItem_unitCostAtReceipt_nonnegative_check"
  CHECK ("unitCostAtReceipt" IS NULL OR "unitCostAtReceipt" >= 0);

-- Existing inventory and historic movements are deliberately left unvalued.
-- Their source cost is not reliably recoverable from the pre-costing ledger.
-- New supplier receipts establish a trustworthy moving-average cost from this point forward.
