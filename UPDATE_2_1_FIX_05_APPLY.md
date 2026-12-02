# Update 2.1 — Fix 05

## Purpose

Fix the Playwright authentication failures identified in the latest test run.

The failed browser sign-in requests were returning HTTP 429 because the test server runs a production build with `next start` (`NODE_ENV=production`). The previous E2E rate-limit condition incorrectly disabled the test threshold in that mode. The authentication E2E test also created a user without an application role, while the dashboard correctly requires the `dashboard.view` permission.

## Files

- `src/server/auth/auth-options.ts`: recognize the explicit Playwright test flag even when `next start` sets `NODE_ENV=production`, but only for loopback auth origins (`localhost`, `127.0.0.1`, or `::1`). The normal sign-in limit remains five attempts per 60 seconds for all other environments/hosts.
- `tests/e2e/authentication.spec.ts`: use an Admin role fixture so the sign-in/sign-out test verifies authentication independently from the dashboard's role authorization check.

## Apply

1. Stop the running Next.js server and any Playwright process.
2. Extract this patch into the existing `nasq-retail` project root and replace the listed files.
3. Do not edit `.env`, run migrations, or run the seed script. This patch does not change the database schema or stored records.
4. From the project root, run:

```powershell
npm run lint
npm run typecheck
npm run test:e2e
```

`npm run test:e2e` runs a fresh production build and starts its own isolated local server. Do not start `npm run dev` alongside it.

## Expected verification

The previously failing authentication, dashboard-layout, category-permission, and users-permission sign-in flows should no longer be rejected by the E2E rate limiter. The authentication sign-in/sign-out test should reach `/dashboard` using an Admin fixture. Confirm the actual result from the local command output before closing Update 2.1.
