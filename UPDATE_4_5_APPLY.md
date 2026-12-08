# Nasq — Update 4.5 Financial Reports (Backend)

## Before applying

1. Make a backup of the project folder or commit the current working state.
2. Confirm Update 4.4 and its fixes are already applied and all current tests pass.
3. Stop the local Next.js development server before replacing files.

## Apply

1. Extract this ZIP directly into the project root: `nasq-retail`.
2. Allow the listed files to overwrite their matching paths.
3. Do not delete or replace `.env`, `.git`, `node_modules`, `.next`, generated Prisma files, uploads, database folders, or any files not listed in the patch manifest.
4. No dependency installation or Prisma migration is required for this update.

## Files added

- `src/modules/accounting/financial-reports-validation.ts`
- `src/modules/accounting/financial-report-calculations.ts`
- `src/modules/accounting/financial-reports.ts`
- `src/app/api/admin/finance/reports/route.ts`
- `tests/unit/financial-report-calculations.test.ts`
- `tests/unit/financial-reports-validation.test.ts`
- `tests/integration/financial-reports.test.ts`
- `tests/integration/financial-reports-cash-inventory.test.ts`
- `docs/financial-reports.md`

## Validation sequence

Run the focused unit tests first:

```powershell
npx vitest run --config vitest.config.ts tests/unit/financial-reports-validation.test.ts tests/unit/financial-report-calculations.test.ts --maxWorkers=1 --no-file-parallelism
```

Then run the focused integration tests:

```powershell
npx vitest run --config vitest.config.ts tests/integration/financial-reports.test.ts tests/integration/financial-reports-cash-inventory.test.ts --maxWorkers=1 --no-file-parallelism
```

Then run the project checks:

```powershell
npm run lint
npm run typecheck
npm run build
```

Stop at the first failing command and send the full terminal output before making any additional changes.

## API smoke checks

Use an authenticated administrator account with `finance.view` permission:

```text
/api/admin/finance/reports?type=general-ledger&from=2026-12-01&to=2026-12-07
/api/admin/finance/reports?type=trial-balance&from=2026-12-01&to=2026-12-07
/api/admin/finance/reports?type=profit-loss&from=2026-12-01&to=2026-12-07
/api/admin/finance/reports?type=cash-flow&from=2026-12-01&to=2026-12-07
/api/admin/finance/reports?type=supplier-balances&from=2026-12-01&to=2026-12-07
/api/admin/finance/reports?type=inventory-valuation
```

For General Ledger transaction detail, add `&accountId=<chart-account-id>`.

## Important scope notes

- This is a backend/data/API update only. It intentionally does not add a financial reports page or alter the existing dashboard layout; those screens must use the approved UI/UX design file.
- Customer balances and a separated COGS report remain explicitly unavailable until customer receivables and sales-cost posting are implemented in the later POS/store phases.
- Inventory valuation is a current snapshot; it does not reconstruct previous dates.
- No `npm install`, `prisma generate`, migration, `db push`, reset, or seed command is required by this patch.
