# Nasq — Update 6.1 Fix 01: Typed Routes and Lint

## Apply

1. Back up the current project.
2. Extract this ZIP into the project root (`nasq-retail`), preserving paths and replacing the included files.
3. No database migration or Prisma generation is required for this fix.

## Files

- `src/components/storefront/storefront-catalog-view.tsx`
  - Uses Next.js `Route` for the pagination href helper and the component's route prop.
  - Keeps typed-route validation enabled; no `typedRoutes` config change or untyped URL workaround.
- `src/modules/storefront/storefront.ts`
  - Changes the filtered collection binding from `let` to `const`; the existing sort operations mutate the collection and do not reassign it.

## Important command order

Next.js generates the route declarations under `.next/types` from the route files. Because 6.1 adds new routes, regenerate those declarations before running standalone TypeScript checking:

```bash
npx next typegen
npm run typecheck
npm run lint
npm run build
npx playwright test tests/e2e/home.spec.ts tests/e2e/storefront.spec.ts --workers=1 --reporter=list
```

No need to rerun unit or integration tests for this two-file typing/lint fix; they passed in the preceding 6.1 run (151 unit and 31 integration tests).
