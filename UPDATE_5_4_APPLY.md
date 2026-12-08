# Apply Update 5.4 — POS Cashier Sessions

1. Make a backup of the project and database.
2. Extract this ZIP into the project root and allow the included files to overwrite their existing paths.
3. Run the Prisma migration against the target database:

   ```bash
   npm run db:migrate
   ```

4. Regenerate Prisma Client and run the project checks:

   ```bash
   npm run db:generate
   npm run db:validate
   npm run typecheck
   npm run lint
   npm run test:unit
   npm run test:integration
   npm run build
   npx playwright test tests/e2e/pos-interface.spec.ts --workers=1 --reporter=list
   ```

   The Playwright configuration starts the production server. Run the build before the E2E command; do not run the E2E test against an old `.next` build.

## Included behavior

- Open a cashier session with an active cash account and opening float.
- Enforce one open session per cashier at the database level.
- Show current-session sales and collections grouped by payment method.
- Link new POS sales to the open session and reject new sales without one.
- Close the session using the actual cash count and persist the expected/actual difference and audit trail.

## Database note

The migration creates `PosCashierSession`, adds the nullable `PosSale.cashierSessionId` relation, and creates a partial unique index for one open session per cashier. Existing POS sales remain unchanged and are not assigned to a synthetic session.

## Accounting note

Opening float and session close do not create accounting journal entries. POS sale accounting remains the responsibility of Update 5.3. See `docs/pos-cashier-sessions.md` for reconciliation boundaries.
