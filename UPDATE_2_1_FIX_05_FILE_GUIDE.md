# Fix 05 — File guide

- `src/server/auth/auth-options.ts`: E2E-only sign-in rate-limit override, restricted to loopback URLs. Production/non-local authentication retains the five-attempt limit.
- `tests/e2e/authentication.spec.ts`: authentication success test now creates and removes an Admin role fixture because `/dashboard` is permission-protected.

No Prisma schema, migration, seed, production auth credentials, or category business logic is changed.
