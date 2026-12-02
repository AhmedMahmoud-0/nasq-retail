# Update 1.6 — Fix 03

## Purpose
Fix the single ESLint `prefer-const` error in `tests/integration/business-settings-audit.test.ts`.

The array is mutated with `.push()` but its binding is never reassigned, so `const` is correct and preserves the test behavior.

## Apply
Extract this patch into the project root (`nasq-retail`) and replace the existing file:
`tests/integration/business-settings-audit.test.ts`

No database migration, seed, dependency installation, or other file replacement is required.

## Verify
Run from the project root:
```powershell
npm run lint
```
