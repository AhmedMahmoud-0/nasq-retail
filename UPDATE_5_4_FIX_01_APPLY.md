# Update 5.4 — Fix 01 (TypeScript and ESLint)

## Apply

1. Keep the database as-is. The Update 5.4 migration has already been applied successfully; this fix contains no schema or migration changes.
2. Extract this ZIP into the project root and overwrite the two source files at their included paths:
   - `src/modules/pos/pos-sales.ts`
   - `src/components/pos/pos-workspace.tsx`

## Fixes

- Narrow the optional `cashMovement` relation with an explicit null check before reading payment fields, resolving TS18047.
- Ensure the initial session-loading effect reaches an asynchronous boundary before the session loader performs React state updates, resolving `react-hooks/set-state-in-effect`.
- Preserve the loading indicator during session refreshes triggered by checkout conflicts or successful sales.

## Validation

Run the project checks in the project root. Run the production build before Playwright because the configured web server uses `next start`.
