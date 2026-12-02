# NASQ Update 1.5 — File Guide

## Existing files to replace (9)

| Path | Change |
|---|---|
| `.env.example` | Documents optional first-run seed variables. Your real `.env` must be edited manually and must not be replaced. |
| `package.json` | Adds the `db:seed` script; no dependency changes. |
| `prisma/schema.prisma` | Adds StoreSettings, Branch, Warehouse, and AuditLog models and the User audit relation. |
| `src/app/api/admin/users/route.ts` | Passes the authenticated actor into user creation so the action can be audited. |
| `src/components/layout/dashboard-shell.tsx` | Adds Settings and Audit navigation icons. |
| `src/modules/users/navigation.ts` | Adds permission-filtered links for Settings and Audit. |
| `src/modules/users/user-management.ts` | Writes audit records for user creation, role changes, and activation/deactivation. |
| `tests/unit/dashboard-navigation.test.ts` | Updates Admin navigation expectations for the two new protected links. |
| `tests/e2e/dashboard-layout.spec.ts` | Verifies Admin sees Settings/Audit and Cashier does not. |

## New files (13)

| Path | Purpose |
|---|---|
| `prisma/migrations/20261201170000_add_business_settings_audit/migration.sql` | Adds the four business setup and audit tables. |
| `scripts/seed-initial-data.ts` | Idempotent initial settings/branch/warehouse seed and first Admin provisioning through Better Auth. |
| `src/modules/settings/validation.ts` | Strict validation for store name, ISO currency code, and IANA time zone. |
| `src/modules/settings/business-settings.ts` | Reads and updates settings, branch, and warehouse; settings changes are audited transactionally. |
| `src/modules/audit/audit-log.ts` | Reads recent audit events with bounded search and pagination. |
| `src/app/api/admin/settings/route.ts` | Permission-protected GET/PUT endpoint for business settings. |
| `src/components/settings/business-settings-form.tsx` | Arabic settings form and read-only primary branch/warehouse summary. |
| `src/app/dashboard/settings/page.tsx` | Protected Settings page. |
| `src/app/dashboard/audit/page.tsx` | Protected, read-only Audit Log page with before/after details. |
| `tests/unit/business-settings-validation.test.ts` | Unit tests for settings validation. |
| `tests/integration/business-settings-audit.test.ts` | Integration coverage for seed data, settings changes, and audit records. |
| `tests/e2e/business-settings.spec.ts` | E2E coverage for Admin access and Cashier denial. |
| `docs/business-settings-audit.md` | Scope, seed, and audit documentation. |

## Preserved files

Do not replace `.env`, `package-lock.json`, Prisma generated client files, or unrelated project files. No new npm package is added.
