# Update 2.1 — Fix 04

## Purpose
Stabilize browser tests by running them against the production Next.js server instead of `next dev`. The repeated `destination stream errored while writing data` messages and inconsistent route/API completion were observed while Playwright was using the development server.

## Files
- `package.json`: `test:e2e` now creates a fresh production build before Playwright starts.
- `playwright.config.ts`: Playwright starts `next start`, keeps one worker, disables server reuse, and sets `NASQ_E2E_TEST_MODE=1` for that server.
- `src/components/auth/login-form.tsx`: after Better Auth confirms successful sign-in, uses a full document navigation to `/dashboard` so the next server request reads the newly set session cookie. The callback is handled explicitly by the component to avoid competing client/router redirects.
- `tests/e2e/authentication.spec.ts`: the anonymous `/api/me` assertion uses Playwright's isolated `request` fixture rather than the page context.

## Apply
1. Stop any `npm run dev` process using port 3000 (`Ctrl+C`).
2. Extract this patch into the project root and replace the listed files.
3. Do not run migrations or seed; this patch does not modify the schema or database records.
4. Run the commands in the project root:

```powershell
npm run lint
npm run typecheck
npm run test:e2e
```

`npm run test:e2e` now runs `npm run build` automatically, then starts the production server for Playwright. Do not start a separate dev server while the test command is running.

## Expected result
All 21 E2E tests pass. This patch has not been executed against the user's local PostgreSQL database; report the actual command output before closing Update 2.1.
