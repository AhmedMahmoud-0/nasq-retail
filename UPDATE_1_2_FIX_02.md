# NASQ Update 1.2 — Fix 02

This is a small patch for the two issues reported after Fix 01.

## Replace these files only

- `src/components/auth/login-form.tsx`
- `tests/e2e/authentication.spec.ts`

Extract this ZIP into the existing `nasq-retail` project root and merge folders. Approve replacement of those two files. Do not replace `.env`, `package.json`, `package-lock.json`, Prisma files, or any database contents.

## What this fixes

1. Removes synchronous state updates from `useEffect` in the login form. Hydration state is now read through React `useSyncExternalStore`, preserving the submit-button hydration guard without the `react-hooks/set-state-in-effect` lint error.
2. Narrows the invalid-credentials E2E assertion to the login error paragraph. This avoids matching Next.js's separate route-announcer element, which also has `role="alert"`.

## Run only the relevant checks

```powershell
npm run lint
npx playwright test tests/e2e/authentication.spec.ts --workers=1 --reporter=list
```

TypeScript already passed in the previous run and neither patch change modifies types outside the login component. If both checks pass, run the complete E2E suite:

```powershell
npm run test:e2e
```

No dependency installation, Prisma validation, migration, client generation, or production build is needed for this fix.
