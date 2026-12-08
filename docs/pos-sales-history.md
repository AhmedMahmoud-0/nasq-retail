# POS Sales History — Update 5.5

## Scope

Update 5.5 adds a read-only history workspace for completed POS sales. It uses the sale, item, payment, cashier, warehouse and cashier-session records created by Updates 5.3 and 5.4.

Included:
- Paginated sales list, newest first.
- Search by sale number, product name, SKU, cashier name or cashier-session number.
- Date range filtering using Cairo calendar days, converted to UTC boundaries on the server.
- Payment-method and cashier filters.
- Summary totals for the full filtered result set, not only the visible page.
- Sale details with saved item snapshots, quantities, unit prices, item discounts, sale totals, payment method, cash account and payment reference.
- Reprint the existing receipt from the sale details using the browser print dialog, with 58 mm, 80 mm and A4 layouts. Reprinting only reads the saved sale details; it does not submit checkout, create a sale, decrement stock or post another journal entry. The receipt content width follows the selected 58 mm or 80 mm option; the matching roll/paper size must also be selected in the browser print dialog or printer driver. Actual printer compatibility depends on the selected device and browser and must be verified on the target cashier device.
- Cashier-level access control: cashiers can see only their own sales; administrators can see all cashiers and filter by cashier.
- Independent `pos.sales.view` permission on the page and both read APIs.

Not included:
- Returns, exchanges, refunds, cancellations or reversing accounting entries. These belong to Phase 7.1.
- Editing a completed sale, changing its payment or changing historical item data.
- Historical inventory adjustment or cost disclosure to cashiers.
- Customer/phone search and customer receipt details are not available because POS sales are not yet linked to the customer module (Phase 6.2).
- The current POS sale schema stores one completed-sale status only, so status filtering is not exposed as a configurable filter yet.
- The current sale/payment snapshots do not store receipt logo, historical variant color/size labels, cash tendered amount or change. The receipt prints the configured store name, saved SKU/item/price/discount/payment data, and marks the customer as not linked rather than inventing missing values.

## Routes

- Page: `/dashboard/pos/sales`
- List API: `GET /api/pos/sales`
- Detail API: `GET /api/pos/sales/{saleId}`

List query parameters:
- `search`: up to 100 characters.
- `from`, `to`: `YYYY-MM-DD`, interpreted as Africa/Cairo calendar dates.
- `paymentMethodId`: optional payment-method id.
- `cashierUserId`: optional; only applied for administrators.
- `page`: positive integer, defaults to 1.
- `pageSize`: 1–50, defaults to 20.

Both APIs require `pos.sales.view`. The cashier role already receives this permission and is restricted to its own `cashierUserId`; the administrator role can inspect all completed POS sales. Customers are denied at both page and API boundaries.

## Data integrity

The history is read-only and uses persisted POS sale snapshots. The details view does not read current catalog prices or product names as a substitute for historical values. Financial cost fields and journal internals are intentionally not returned.

No Prisma schema change or database migration is required for Update 5.5.
