# Nasq Update 4.5 — Financial Reports UI

## Scope

This patch adds the approved Arabic RTL financial reports screen to the dashboard and a finance navigation entry. It consumes the existing `GET /api/admin/finance/reports` endpoint; it does not add or change database schema, migrations, accounting calculations, or API contracts.

## Reports

- General Ledger account summary and selected-account journal line detail.
- Trial Balance with opening, period, and closing debit/credit totals and balance status.
- Profit & Loss with revenue and expense account detail; it clearly states that COGS is not separated yet.
- Cash flow receipts/payments with per-account reconciliation and source movement list.
- Supplier subledger balances with control-account reconciliation status when mapped.
- Current inventory valuation with warehouse summary, variant detail, unvalued items, and inventory control-account reconciliation when mapped.

## UI behavior

- Arabic-only, RTL, responsive ERP page using the existing Nasq palette and spacing conventions.
- Date presets and custom date range for period reports; current inventory valuation is explicitly a current snapshot.
- General Ledger allows selecting a chart account to load line detail through the existing `accountId` query parameter.
- CSV export is generated from the currently displayed report dataset. Print uses the browser print dialog, where the user may choose Save as PDF. XLSX export is not included.
- Missing customer balances, separated COGS, and historical inventory valuation are explained from the API limitation payload rather than fabricated.
- Access is protected at the page and API boundaries by the existing `finance.view` permission.

## Files

- `src/app/dashboard/finance/reports/page.tsx` (new)
- `src/components/finance/financial-reports-management.tsx` (new)
- `src/modules/users/navigation.ts` (updated)
- `docs/financial-reports-ui.md` (new)

## Apply

Extract into the `nasq-retail` project root and overwrite only the listed existing path. No dependency installation or migration is required.
