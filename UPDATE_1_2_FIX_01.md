# NASQ — Update 1.2 Fix 01

This is a focused patch for the three Playwright E2E failures reported during Update 1.2.

## Replace these files

- `next.config.ts`
- `playwright.config.ts`
- `src/components/auth/login-form.tsx`
- `tests/e2e/authentication.spec.ts`

No package or Prisma schema change is included. Do not run `npm install`, Prisma migrations, or Prisma generation for this fix.

## Changes

- Aligns Playwright's default base URL with `BETTER_AUTH_URL` (`localhost`).
- Explicitly allows `127.0.0.1` as an additional Next.js development origin.
- Prevents the login button from becoming clickable until client hydration completes.
- Sets the HTML form method to POST as a fallback, preventing credentials from being placed in the URL if JavaScript is unavailable.
- Uses the browser context's `page.request` for the anonymous `/api/me` assertion and sets a 10-second request timeout so a hung API response is reported distinctly from the overall E2E timeout.
- Adds an assertion that the password must never appear in the login URL.

## Verification

Run only the focused E2E test first:

```powershell
npx playwright test tests/e2e/authentication.spec.ts --workers=1 --reporter=list
```

If all four tests pass, run the full E2E suite:

```powershell
npm run test:e2e
```

The original build, unit, integration, Prisma, lint, and typecheck checks do not need to be repeated for this config/test-only patch. If the first anonymous `/api/me` check still fails or times out, capture the Next.js server output around that request; that would be a separate API runtime issue.
