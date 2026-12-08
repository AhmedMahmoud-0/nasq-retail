# Nasq Update 5.4 — Fix 02 (React Effect Lint)

## Apply
1. Extract this ZIP at the project root.
2. Replace `src/components/pos/pos-workspace.tsx`.
3. No database migration or Prisma regeneration is required for this patch.

## Change
The POS session loader now performs the state updates in Promise callbacks (`then` / `catch` / `finally`) rather than in an async function that is invoked directly by `useEffect`. This avoids the `react-hooks/set-state-in-effect` false positive while retaining the same loading, success, and error behavior. Existing manual refresh calls continue to use the same loader.

## Verify
Run:

```bash
npm run lint
npm run typecheck
npm run build
npx playwright test tests/e2e/pos-interface.spec.ts --workers=1 --reporter=list
```
