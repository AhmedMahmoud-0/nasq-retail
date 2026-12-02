# Update 1.4 — Admin Layout

## Package type

Patch only. This update is designed to be merged into the current NASQ project after Update 1.3 and Fix 01 have been applied and verified.

## Replace these existing files

- `src/app/dashboard/page.tsx`
- `src/app/dashboard/users/page.tsx`
- `src/app/dashboard/roles/page.tsx`
- `src/components/users/users-management.tsx`

## Add all new files

Keep the included paths exactly as provided:

- `src/app/dashboard/layout.tsx`
- `src/app/dashboard/loading.tsx`
- `src/app/dashboard/error.tsx`
- `src/components/layout/dashboard-shell.tsx`
- `src/components/layout/dashboard-page-header.tsx`
- `src/components/ui/feedback-state.tsx`
- `src/modules/users/navigation.ts`
- `tests/unit/dashboard-navigation.test.ts`
- `tests/e2e/dashboard-layout.spec.ts`
- `docs/admin-layout.md`
- `UPDATE_1_4_FILE_GUIDE.md`
- `UPDATE_1_4_SUMMARY.txt`

## Do not replace or delete

- `.env` or `.env.example`
- `package.json` or `package-lock.json`
- `prisma/schema.prisma` or any migration
- `src/server/auth/*`
- `src/modules/users/permissions.ts`
- `src/modules/users/authorization.ts`
- `src/generated/prisma`
- `.git`, `node_modules`, or `.next`
- The local PostgreSQL database

## Dependencies and database

- No new dependency.
- No environment variable change.
- No Prisma schema change or migration.
- No database setup command is required.

## Verify

Run from the project root:

```powershell
npm run lint
npm run typecheck
npm run test:unit
npm run test:e2e
npm run build
```

No `npm install`, Prisma validation, migration, or client generation is required by this UI/layout-only update.

## Expected behavior

- Admin sees Dashboard, Users, and Roles/Permissions navigation.
- Cashier sees only the dashboard link currently available to that role; no administration links are rendered.
- Customer remains outside the protected dashboard and is redirected by the existing page-level permission guard.
- Desktop uses a right-side RTL sidebar and a shared header.
- Tablet and mobile use an accessible collapsible navigation panel.
- Active navigation is identified with `aria-current="page"`.
- Dashboard route loading and rendering errors have dedicated Arabic states, and reusable loading/error/empty state UI is available.
- Existing page/API permission checks remain authoritative on the server. Navigation filtering is presentation only and does not replace authorization.

Stop at the first failed check and share the complete output before applying another update.
