# NASQ Update 1.5 — Apply Instructions

## Before applying

- Confirm Update 1.4 and its Fix 01 are already merged and validated.
- Stop the Next.js development server.
- Keep a backup of the project folder.

## Apply the Patch

1. Extract this ZIP into the existing `nasq-retail` project root.
2. Merge folders when Windows asks.
3. Replace only the nine files listed in `UPDATE_1_5_FILE_GUIDE.md`.
4. Add all new files at their exact paths.

Do not replace or delete `.env`, `package-lock.json`, `node_modules`, `.git`, `.next`, `src/generated/prisma`, or the PostgreSQL database. `.env.example` is included as a replacement; your existing `.env` is not.

## First Admin and initial data

The new migration creates the settings, branch, warehouse, and audit tables. The seed command then creates the first Admin and initial V1 business records.

When the database does not already contain an active Admin, temporarily add these values to your existing `.env` before running the seed:

```dotenv
NASQ_INITIAL_ADMIN_NAME="Your Admin Name"
NASQ_INITIAL_ADMIN_EMAIL="admin@example.com"
NASQ_INITIAL_ADMIN_PASSWORD="Choose-a-unique-password-at-least-12-chars"
```

The password must be 12–128 characters. Choose a unique password and save it in your password manager.

Leave `NASQ_STORE_CURRENCY` and `NASQ_STORE_TIME_ZONE` empty for the first seed. The project brief does not lock the currency or time zone, so the first Admin will select both in the protected Settings page after signing in.

After `npm run db:seed` succeeds, immediately remove `NASQ_INITIAL_ADMIN_PASSWORD` from `.env` and save the file. The password is hashed by Better Auth and is not stored in the audit log. The seed is idempotent and does not reset an existing Admin password or overwrite configured store settings.

## Commands

Run from the project root, in this order:

```powershell
npm run db:validate
npm run db:migrate
npm run db:generate
npm run db:seed
npm run db:check
npm run lint
npm run typecheck
npm run test:unit
npm run test:integration
npm run test:e2e
npm run build
```

No `npm install` is required: this update adds a package script but no dependencies. Do not run `npx playwright install` again; the browser was installed in Update 1.1.

If any command fails, stop at that command and send the full output before continuing.

## What the seed creates

- Store settings record named `نَسَق`; currency and time zone remain blank unless you set the optional variables above.
- Primary branch: `MAIN` / `الفرع الرئيسي`.
- Primary warehouse: `MAIN` / `المخزن الرئيسي`, linked to the main branch.
- Three existing built-in roles and the 27 permissions are verified, not duplicated.
- First Admin account, assigned the built-in `admin` role.
- Initial setup and initial Admin audit events.

The seed does not create products, stock, suppliers, sales, financial balances, tax rates, shipping zones, or payment-provider settings. Those remain in later phases or require separate business decisions.
