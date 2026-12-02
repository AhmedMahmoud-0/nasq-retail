# Update 1.5 — Business Settings & Audit

## Scope

- Store settings: store display name, currency code, and IANA time-zone identifier.
- Initial primary branch and primary warehouse for the single-branch V1.
- Append-only audit events for initial setup, initial Admin creation, user creation, role changes, account activation/deactivation, and store-setting changes.
- Idempotent first-run seed that provisions the first Admin account through Better Auth.

## Initial seed

The migration creates the tables only. Run `npm run db:seed` after deployment of the migration and Prisma Client generation.

When the database does not already contain an active Admin, add these temporary values to `.env` before the first seed:

```dotenv
NASQ_INITIAL_ADMIN_NAME="Your Admin Name"
NASQ_INITIAL_ADMIN_EMAIL="admin@example.com"
NASQ_INITIAL_ADMIN_PASSWORD="A-unique-password-at-least-12-characters"
```

Leave `NASQ_STORE_CURRENCY` and `NASQ_STORE_TIME_ZONE` empty. The project brief does not approve fixed defaults for either value; the first Admin sets them in the protected Settings page after signing in. Remove `NASQ_INITIAL_ADMIN_PASSWORD` from `.env` immediately after the seed succeeds. The password is stored only as the Better Auth password hash and is never written to the audit log.

The seed is idempotent: it does not overwrite store settings, branch/warehouse names, an existing Admin account, or an existing Admin password. If an Admin already exists, it leaves the account unchanged.

## Audit boundaries

- Audit rows are append-only from the application UI; there is no update/delete route.
- Actor name/email are captured as a historical snapshot; actor relation becomes null if an account is later deleted.
- Passwords, authentication tokens, secrets, and session tokens are never included in before/after data.
- Audit viewing requires `audit.view`; business-setting changes require `settings.manage` on the server.
- Cashier and Customer do not receive either permission.

## Initial branch and warehouse

The seed creates `MAIN` / `الفرع الرئيسي` and `MAIN` / `المخزن الرئيسي`, linked together. These are initial V1 records, not a branch or warehouse management module. Broader warehouse operations are part of later phases.
