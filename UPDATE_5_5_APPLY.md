# Apply Update 5.5 — POS Sales History

1. Take a backup of the project folder.
2. Extract the ZIP at the project root and replace the included files while preserving the folder structure.
3. No database migration is included or required. No Prisma schema change is included.
4. Run the commands below in order from the project root:

```bash
npm run typecheck
npm run lint
npm run test:unit
npm run test:integration
npm run build
npx playwright test tests/e2e/pos-interface.spec.ts --workers=1 --reporter=list
```

The update adds a read-only sales-history page and APIs, including receipt reprinting through the browser print dialog (58 mm, 80 mm or A4). Reprinting only reads the original sale and does not create another sale or repeat inventory/accounting writes. The update does not alter checkout, cashier-session, inventory, payment or accounting write paths. For thermal printing, select the same 58 mm or 80 mm paper size in the browser print dialog or printer driver. Direct printer compatibility depends on the target printer and browser and must be checked on the cashier device.
