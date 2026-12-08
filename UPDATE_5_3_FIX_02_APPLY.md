# Nasq Update 5.3 — Fix 02

## Root cause
The local UI type for `JournalEntry.sourceType` was extended for `POS_SALE` but accidentally omitted the existing `EXPENSE` enum member. The Prisma schema includes both values.

## Included file
- `src/components/finance/journal-entries-management.tsx`

## Change
- Adds `EXPENSE` to the `JournalEntry.sourceType` union.
- Adds the matching Arabic source label `مصروف تشغيلي`.
- Preserves all other source types, including `POS_SALE`.

No database schema, migration, or business logic changes are included.

## Apply
Extract this ZIP into the project root and replace the included file.

## Verify
Run `npm run typecheck` first. Only run `npm run build` after typecheck passes. The Playwright webServer uses `next start`, so it requires a successful fresh build.
