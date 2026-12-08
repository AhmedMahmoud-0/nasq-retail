# Nasq — Update 4.2: Accounting Engine

## Before applying

1. Stop the local development server.
2. Back up the PostgreSQL database.
3. Extract this ZIP into the `nasq-retail` project root and allow it to replace the included files.
4. Keep the existing `.env` file. This update does not include environment secrets.
5. Use Node.js 24 as required by this project's `package.json` engines field.

## Apply the database changes

Run each command separately, in this order:

```bash
npm run db:validate
npm run db:migrate
npm run db:generate
```

The update adds three migrations:

- `20261203120000_add_inventory_transit_key`
- `20261203120100_seed_inventory_transit_account`
- `20261203120200_create_accounting_journal`

The migration creates the journal tables and constraints, seeds the `مخزون بالطريق` control account, and backfills an already-finalized opening-balance set into a posted journal entry when its data is complete and balanced.

## Run verification

```bash
npm run lint
npm run typecheck
npm run test:unit
npm run test:integration
npm run test:e2e
```

The six existing ESLint warnings in `src/components/catalog/products-management.tsx` are known from earlier updates; they are not introduced by Update 4.2. Report any new error separately.

## Operational notes

- Select the business currency before creating journal drafts or new purchase invoices.
- Once a journal (including a draft), purchase document, or an opening-balance set is finalized or at least one opening-balance line exists, general settings cannot change the business currency. A supported currency-conversion process would need a separate update.
- Manual journals are saved as drafts and only affect the posted journal after balanced posting.
- Purchase invoice approval posts inventory-in-transit against the supplier account. Each receipt transfers the received amount from inventory-in-transit to inventory.
- Purchase payments are not posted to cash/bank journals in this update; that workflow belongs to Update 4.3.
- Previously finalized opening balances are migrated. New purchase invoices snapshot the business currency. Pre-4.2 purchase invoices/receipts are not automatically backfilled because the old records do not reliably preserve the currency/cost snapshots needed for a safe historical journal. Their currency stays unknown (`NULL`); old draft invoices cannot be approved and old approved invoices cannot receive additional stock until their balances are reconciled/re-entered during cutover.
- Automatic source journals cannot be reversed from the journal screen; correction must preserve the originating purchase/supplier/inventory records. Manual posted journals can be reversed with a documented reason.

See `docs/accounting-journal-engine.md` for the detailed posting rules and cutover behavior.
