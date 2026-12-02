# Apply Update 1.3 — Users & Permissions

## Package type

Patch only. Extract this ZIP into the existing `nasq-retail` project folder and merge the included folder structure.

## Replace these existing files

- `prisma/schema.prisma`
- `src/server/auth/auth-options.ts`
- `src/server/auth/session.ts`
- `src/app/dashboard/page.tsx`
- `tests/e2e/authentication.spec.ts`

## Add all new files

Keep every new file at the exact path supplied in the ZIP, including the new Prisma migration, user module, protected APIs, management pages, test fixtures, tests, and documentation.

## Do not replace or delete

- `.env`
- `.env.example`
- `package.json` or `package-lock.json`
- `.git`
- `node_modules`
- `.next`
- `src/generated/prisma`
- Existing authentication migration `20261130190000_add_authentication`
- Existing local PostgreSQL database

## Environment

No new environment variables or dependencies are required. Keep the current `DATABASE_URL`, `BETTER_AUTH_SECRET`, and `BETTER_AUTH_URL` unchanged.

## Apply database migration

Run from the project root after merging the patch:

```powershell
npm run db:validate
npm run db:migrate
npm run db:generate
```

The migration adds RBAC tables and seeds the three built-in roles and permissions in the existing `nasq_retail` database.

## Verify

```powershell
npm run lint
npm run typecheck
npm run test:unit
npm run test:integration
npm run test:e2e
npm run build
```

Do not continue after a failed command. Send the complete error output so the failing item can be corrected before broader testing.

## Expected behavior

- Admin can access user and role management APIs/pages.
- Cashier can access the dashboard and POS-oriented permissions but cannot access users/roles administration or financial permissions.
- Customer cannot access the administration dashboard.
- Inactive users cannot establish or continue authenticated access; their sessions are deleted on deactivation.
- The final active Admin cannot be deactivated or stripped of the Admin role.
- The first real Admin account is created in Update 1.5, not this update.
