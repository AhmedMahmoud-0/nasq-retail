# Nasq — E2E Fix 01

## Scope

This patch addresses the failures shown in the supplied Playwright output:

1. Repeated login failures caused by the E2E rate-limit override being disabled when Playwright starts the production build with `next start` (`NODE_ENV=production`).
2. The customer dashboard-permission test assuming that a customer signs in to `/dashboard`, although the intended customer landing page is `/account`.

## Files to replace

- `src/server/auth/auth-options.ts`
- `tests/e2e/permissions.spec.ts`

Copy both files into the project root and replace the existing files at the same paths.

## Behavior and safety

- The E2E login/sign-up threshold is raised to 100 requests per 60 seconds only when `NASQ_E2E_TEST_MODE=1` and the Better Auth base URL resolves to `localhost`, `127.0.0.1`, or `::1`.
- The production threshold remains 5 requests per 60 seconds for non-loopback/public hosts, even if the test flag is accidentally present.
- Customer sign-in still lands on `/account`. The permission test now waits for that navigation, explicitly visits `/dashboard`, and verifies that the dashboard layout redirects to `/forbidden`.

## No other changes

- No Prisma schema or migration changes.
- No dependency changes.
- No `.env` changes.
- No production role or permission behavior changes.

## Verification

From the project root, run:

```powershell
npm run test:e2e
```

This runs the production build and the Playwright E2E suite only. It does not run unit or integration tests.
