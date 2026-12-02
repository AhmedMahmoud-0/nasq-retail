# Authentication foundation — Update 1.2

## Scope

This update implements email/password sign-in and sign-out, persisted sessions, server-side page/API protection, expiration handling, and tests for accepted/rejected credentials.

It does not implement public registration, password reset, email verification, customer account management, or role/permission management. Those items are not part of the Update 1.2 acceptance scope in the Master Brief.

## Runtime design

- Better Auth 1.7.29 provides the credential and session lifecycle.
- `@better-auth/prisma-adapter` 1.7.29 persists auth state through the existing Prisma 7 client.
- `BETTER_AUTH_SECRET` is a private server-side signing/encryption secret and must be different per environment.
- `BETTER_AUTH_URL` is the canonical application origin.
- Sessions expire after seven days and are refreshed after one day of use.
- Better Auth's built-in Scrypt password hashing and built-in origin/CSRF protections remain enabled.
- Sign-in requests have an explicit rate limit of five attempts per 60 seconds per Better Auth rate-limit key.

## Access control

`/dashboard` is a temporary protected route proving server-side page protection. Update 1.4 will establish the actual Admin Layout, navigation, and administration routes. `GET /api/me` is a small protected endpoint used to verify API-level session enforcement; it is not a substitute for operation-level authorization, which belongs to Update 1.3.

## Initial user lifecycle

The application auth instance disables public email/password sign-up. The test-only auth instance permits fixture creation and is not imported by the application. The first real Admin account and initial business seed are planned for Update 1.5, after the user/permission model in Update 1.3 exists.

## Database migration

The migration creates only the four Better Auth core tables and their indexes/foreign keys. It does not create roles, permission records, business settings, products, or inventory models.
