# Fix 04 file guide

- `package.json`: build production app before E2E and use Playwright on production build.
- `playwright.config.ts`: start the production server, one worker, no reused server, test-mode environment.
- `src/components/auth/login-form.tsx`: full navigation after successful Better Auth sign-in; callbackURL is omitted so there is one explicit redirect path.
- `tests/e2e/authentication.spec.ts`: use isolated request fixture for anonymous API check.

No Prisma schema, migrations, seed data, or business application behavior outside the login navigation has been changed.
