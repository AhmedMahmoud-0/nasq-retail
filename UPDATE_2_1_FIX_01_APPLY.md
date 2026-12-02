# Update 2.1 — Fix 01

## Scope
This patch fixes the two failures reported after applying Update 2.1:

1. Prisma 7 `Bytes` type mismatch during category image upload. The service now copies uploaded bytes into a `Uint8Array` backed by a concrete `ArrayBuffer` before passing them to Prisma.
2. The categories E2E page-heading locator was matching both the page title and the section title. The assertion now uses an exact accessible name.

## Apply
Extract this patch into the project root (`C:\Users\PC\nasq-retail`) and replace the two files at their relative paths.

No database migration, seed, schema change, or package installation is required. The Update 2.1 migration has already been applied successfully.

## Verify
Run these commands from the project root:

```powershell
npm run lint
npm run typecheck
npm run test:unit
npm run test:integration
npm run test:e2e
npm run build
```
