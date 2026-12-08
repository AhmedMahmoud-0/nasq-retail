# Inventory costing — Moving Weighted Average

## Approved policy

Nasq uses Moving Weighted Average (المتوسط المرجح المتحرك) for the first costing implementation. The method is applied per product variant in the primary warehouse. Each accepted purchase receipt recalculates the average unit cost using the pre-receipt on-hand quantity and average cost plus the incoming quantity and landed unit cost.

`new average = (old quantity × old average + received quantity × landed unit cost) / (old quantity + received quantity)`

The stored unit cost is rounded to four decimal places. Inventory values and movement extended costs are rounded to two decimal places. Quantities remain at three decimal places. All calculations use Prisma Decimal, not JavaScript floating-point arithmetic.

## Landed purchase cost

The invoice line's landed amount is its net line total, less its proportional share of the invoice-level discount, plus its proportional share of freight and other invoice expenses. Allocation is proportional to net line total after line discounts; if that base is zero, the fallback is proportional to line quantity. The result is divided by the invoice line quantity and stored as `PurchaseInvoiceItem.landedUnitCost`.

Each actual receipt snapshots this value in `PurchaseReceiptItem.unitCostAtReceipt` and its corresponding `StockMovement.unitCost`. Partial receipts use the same unit cost, and the weighted average changes only when goods are physically received.

## Outbound movement cost snapshot

Every OUT stock movement snapshots the current moving-average unit cost and the extended movement cost in `StockMovement.unitCost` and `StockMovement.totalCost`. The same path is intended for the sale issue created by the future POS/sales module, so the historic cost will not change when later purchases move the average.

Outbound quantity is rejected when it would make on-hand less than reserved, or negative. Reversals remain append-only; the reversal is a new movement with its own cost snapshot. Reversing an inbound movement is costed as a new issue at the current moving average, while reversing an outbound movement restores the original outbound unit-cost snapshot and recalculates the moving average.

## Existing balances without historic cost

The migration deliberately does not invent costs for stock already on hand. Such balances keep `movingAverageUnitCost = NULL`; they are shown as unvalued and excluded from the priced inventory-value subtotal. They remain unvalued while a positive legacy quantity remains. Once that quantity is depleted, a subsequent priced purchase receipt establishes the moving average. This avoids publishing a misleading inventory value or COGS from unknown historic cost.

## Future accounting integration

This update stores the inventory cost basis and outbound movement snapshots. It does not post General Ledger journals; that belongs to the Accounting phase. The future sale line should reference the related OUT stock movement and copy its `unitCost` and `totalCost` as the sale-time COGS snapshot.
