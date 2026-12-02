# NASQ Update 1.5 — Fix 03

This patch fixes the remaining primary-branch/warehouse setup issue in the initial seed.

## Apply

1. Stop the Next.js development server.
2. Extract this ZIP into the existing `nasq-retail` project root.
3. Replace `scripts/seed-initial-data.ts`.

This patch does not change the database schema, migration history, first Admin credentials, StoreSettings values, or unrelated branch/warehouse records.

## Run

From the project root, run these commands in order:

```powershell
npm run db:seed
npm run test:e2e
```

The seed is idempotent. It creates the `MAIN` branch and warehouse when absent. When those canonical records already exist, it restores their expected names, active/primary flags, and the warehouse-to-branch relationship. It does not reset the existing Admin password or overwrite saved store settings.

If `npm run db:seed` fails, stop there and share its complete output; do not continue to E2E until the seed succeeds.
