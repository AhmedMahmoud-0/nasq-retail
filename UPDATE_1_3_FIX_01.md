# Update 1.3 — Fix 01: E2E sign-in rate limit

## Why this fix exists

The full Playwright suite signs in more than five isolated test users within one minute. The application correctly limits `/sign-in/email` to five attempts per minute, so later E2E tests were receiving a rejected sign-in response before they reached their user-management assertions.

## Replace these two files

- `src/server/auth/auth-options.ts`
- `playwright.config.ts`

No new files are added to the application runtime. No dependency, environment file, database schema, or migration changes are required.

## Behavior

- Normal local use keeps the existing limit: 5 sign-in attempts per minute.
- Production keeps the existing limit: 5 sign-in attempts per minute.
- Only the Next.js web server spawned by Playwright receives `NASQ_E2E_TEST_MODE=1`.
- The higher limit (100 per minute) is enabled only when that explicit flag is set and `NODE_ENV` is not `production`.

If you have a separate `npm run dev` server already running, stop it before running Playwright. The test server must be started by Playwright so it receives the test-only flag.

## Verification

From the project root, run:

```powershell
npm run lint
npm run typecheck
npm run test:e2e
```

No `npm install`, Prisma validation, migration, or client generation is needed for this fix.
