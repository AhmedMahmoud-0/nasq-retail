# Nasq Update 5.3 — Fix 01

## Included files
- `src/components/finance/journal-entries-management.tsx`
- `src/modules/pos/pos-sales.ts`

## Fixes
1. Extends the journal-entry UI source type to include `POS_SALE` and labels it "بيع نقطة البيع". This keeps the finance journal UI compatible with journal entries created by POS checkout.
2. Replaces the `Boolean(savedMovement)` expression with an explicit `savedMovement !== null` guard so TypeScript narrows the nullable cash movement before its properties are read.

No database migration or schema changes are included in this fix.

## Apply
Extract this ZIP into the project root and replace the two files at the paths above.

## Verify
Run typecheck first. Run build only after typecheck succeeds. The Playwright production webServer uses `next start`, so it requires a successful fresh production build beforehand.
