# Nasq 6.1 — Fix 03 (E2E selectors + mobile overflow diagnostics)

## Files
- `tests/e2e/home.spec.ts`
- `tests/e2e/storefront.spec.ts`

## What changed
- The catalog filter assertions now target the visible catalog form. The page intentionally renders desktop and mobile filter forms, so an unscoped label locator matched both copies.
- The disabled favorites assertion is scoped to `<main>`, because the shared header and product detail each contain a disabled favorites control with the same accessible name.
- The mobile overflow assertion now reports viewport/document width and the first 30 rendered elements whose bounding boxes extend outside the viewport. No storefront CSS was changed: the previous test established overflow but did not identify its source, so this patch does not hide or mask the issue.

## Apply
Extract the ZIP into the project root and replace the two files, preserving paths.

## Run
```bash
npx playwright test tests/e2e/home.spec.ts tests/e2e/storefront.spec.ts --workers=1 --reporter=list
```

No database migration or application code change is included. The mobile overflow test may still fail; if it does, its assertion message now contains the offending elements and geometry needed to make a targeted UI fix.
