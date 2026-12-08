# Update 4.5 — Financial Reports UI patch manifest

Only the following project paths are part of this patch:

- `src/app/dashboard/finance/reports/page.tsx` — new protected reports page.
- `src/components/finance/financial-reports-management.tsx` — report tabs, date filters, report tables, account detail, reconciliation status, CSV export, and print/PDF flow.
- `src/modules/users/navigation.ts` — adds the finance reports navigation entry using the existing `finance.view` permission.
- `docs/financial-reports-ui.md` — implementation scope and known boundaries.

No Prisma schema, migration, accounting module, API route, dependency, environment, generated client, or database file is changed by this UI patch.
