# NASQ Update 1.5 — Fix 02

This is a test-only correction for the E2E failures reported after Fix 01.

## What changed

- Removed `waitForResponse` assertions for sign-in from E2E helpers. The tests now verify the observable post-login route or the rendered credential error instead of depending on Better Auth's internal request event.
- Scoped the invalid-login assertion to `p[role="alert"]`, excluding Next.js' separate route-announcer element.
- Scoped the Settings and Audit page headings to `#dashboard-content`, excluding the persistent dashboard banner that repeats the same title.
- Disabled reuse of an already-running development server. Playwright must start its own server with `NASQ_E2E_TEST_MODE=1` and `BETTER_AUTH_URL` set to the test base URL.

No application runtime modules, database schema, migrations, seed data, or dependencies are changed.

## Apply

1. Stop any `npm run dev` process using port 3000.
2. Extract this ZIP into the existing `nasq-retail` project root and replace only the five files at the paths listed in the manifest.
3. Run the E2E suite from PowerShell in the project root:

```powershell
npm run test:e2e
```

Do not run `db:seed`, migrations, or change `.env` for this fix.

Because `reuseExistingServer` is disabled, the test run will fail to start if another process still occupies port 3000. Stop that process rather than changing the database or authentication settings.

## Verification status

The patch files were checked for TypeScript/TSX syntax and expected file paths. The Playwright suite cannot be executed in this packaging environment because the project-local dependencies, browser runtime, and local PostgreSQL service are not available here. Treat Fix 02 as unverified until the user's E2E run completes.
