# POS Checkout & Payment — Update 5.3

## Scope

Update 5.3 adds one-tender POS checkout using the existing Finance Cash Accounts and Finance Payment Methods. A cashier can select an active method and an active cash/bank account, provide a reference when the method requires one, and confirm the sale.

The checkout endpoint requires `pos.sales.create`; it does not require `finance.view` or `finance.manage`. The payment-options endpoint returns only active account labels/types and active methods; it does not expose cash-account balances or finance administration data. The checkout response also omits inventory cost and journal details from the cashier-facing payload.

## Atomic completion

One PostgreSQL transaction performs all of the following:

1. Rechecks the cashier, method, collection account, current product/variant status, current price, available stock, and moving-average unit cost.
2. Locks inventory balance rows in sorted variant-ID order and prevents sale quantities from consuming reserved stock.
3. Creates a completed POS sale and immutable line snapshots.
4. Reduces on-hand stock and appends matching `ISSUE`/`OUT` stock movements.
5. Posts the sales receipt and cost-of-goods-sold journal lines using the `SALES`, `INVENTORY`, and built-in `5100` cost-of-goods-sold accounts.
6. Creates a linked `POS_SALE` receipt in Cash Movements and an audit event.

A failure anywhere rolls back the sale, payment, journal, stock movements, and inventory balance updates together.

## Integrity and boundaries

- The server recalculates prices and totals; it never trusts client-side subtotal, discount amount, total, or stock availability.
- The expected cart unit price must still match the current catalog price. A changed price rejects checkout and asks the cashier to refresh/review the cart.
- A unique idempotency key prevents duplicate sale/payment/stock posting when a cashier retries the same submission.
- A valid moving-average cost is required before checkout so inventory and COGS are posted consistently.
- One payment method and one collection account are supported per sale in this update. Split tender, change calculation, printed receipts, cashier shift control, returns, and POS sales history are outside this update.
- A net sale total of zero is rejected. The cart itself can still calculate discounts; checkout enforces that a positive amount is collected.
