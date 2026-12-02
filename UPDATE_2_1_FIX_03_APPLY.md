# Update 2.1 — Fix 03

## Root cause

The customer sign-in flow already calls `router.replace('/dashboard')`. The dashboard layout rejects customer accounts and redirects them to `/forbidden`. The E2E test immediately called a second `page.goto('/dashboard')` after waiting only for the sign-in API response, interrupting the first in-flight client navigation. Playwright then reported `net::ERR_ABORTED`.

## Change

- Updated only `tests/e2e/permissions.spec.ts`.
- Removed the redundant second navigation.
- The test now waits for the real post-login route to settle at `/forbidden` and checks the forbidden heading.
- No application code, permissions, database schema, migration, or seed data changed.

## Apply

1. Stop no server; this is a test-only change.
2. Extract this ZIP at the root of `C:\Users\PC\nasq-retail` and replace the existing file.
3. Run:

```powershell
npm run lint
npm run test:e2e
```

No migration, seed, dependency installation, typecheck, or build is required for this one-file E2E test adjustment. The application build had already passed before this patch.
