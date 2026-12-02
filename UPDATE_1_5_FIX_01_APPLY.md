# Update 1.5 — Fix 01

## What this patch changes

- Runs Playwright with one local worker to prevent concurrent browser tests from overloading the Next.js development server and the local PostgreSQL instance.
- Changes browser navigation waits in E2E specs to `domcontentloaded`; tests then wait for the specific page elements and state they need instead of waiting for every resource to finish loading.
- Makes the authentication E2E tests wait for the sign-in API response and for the login button to be hydrated/enabled before submitting.

No application authentication logic, database schema, migration, or business data is changed by this fix.

## Apply

1. Extract this ZIP into the existing `nasq-retail` project folder and merge/replace the included files.
2. From PowerShell in the project folder, run:

```powershell
npm run db:seed
npm run test:e2e
```

`db:seed` is idempotent for the initial business setup: it preserves existing store settings and existing Admin credentials, and creates the missing `MAIN` branch / warehouse records. It does not reset passwords.

If `db:seed` stops with an error, stop there and retain the full terminal output. Do not delete the database, reset credentials, or edit `.env` values to work around the error.

## Expected result

- The three authentication E2E tests complete without parallel navigation contention.
- The business-settings E2E test finds `الفرع الرئيسي` and `المخزن الرئيسي` after the seed completes successfully.
- All existing business rules and server-side permission checks remain unchanged.

This patch has been inspected for the expected file paths and syntax. The E2E suite has not been executed in this packaging environment because the project dependencies and local PostgreSQL service are not available here.
