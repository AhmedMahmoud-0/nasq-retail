# نَسَق — Update 1.2 File Guide

## Added

- `src/server/auth/auth-options.ts` — shared Better Auth configuration.
- `src/server/auth/auth.ts` — production authentication instance; public sign-up is disabled.
- `src/server/auth/session.ts` — server-side session retrieval and page/API guards.
- `src/lib/auth-client.ts` — browser authentication client.
- `src/app/api/auth/[...all]/route.ts` — Better Auth route handlers.
- `src/app/api/me/route.ts` — protected session verification endpoint.
- `src/app/login/page.tsx` and `src/components/auth/login-form.tsx` — Arabic login UI.
- `src/components/auth/sign-out-button.tsx` — sign-out control.
- `src/app/dashboard/page.tsx` — temporary protected page used until Update 1.4.
- `tests/helpers/auth.test-config.ts` — test-only Better Auth instance with test utilities.
- `tests/integration/authentication.test.ts` — database-backed authentication tests.
- `tests/e2e/authentication.spec.ts` — browser authentication and access-control tests.
- `docs/authentication.md` — authentication boundary and behavior documentation.
- `prisma/migrations/20261130190000_add_authentication/` — authentication table migration.

## Replaced or updated

- `package.json` — adds Better Auth packages and migration scripts.
- `.env.example` — documents authentication environment variables.
- `prisma/schema.prisma` — adds the four Better Auth models.
- `src/app/page.tsx` — adds the login entry point.
- `src/server/errors/api-handler.ts` — marks API error responses as non-cacheable.
- `docs/architecture.md` and `README.md` — document the authentication foundation and setup.

## Protected boundaries

- Production application auth has `disableSignUp: true`.
- Test-only user creation is confined to `tests/helpers/auth.test-config.ts`.
- Role-based authorization is not implemented here; it belongs to Update 1.3.
