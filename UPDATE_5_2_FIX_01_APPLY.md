# Nasq Update 5.2 — Fix 01: POS quantity semantics and Playwright locator

## Files to replace
- `src/components/pos/pos-workspace.tsx`
- `tests/e2e/pos-interface.spec.ts`

## Fix
- Replaced the quantity `<output>` element (which exposes an implicit `status` role) with a named `group` containing a plain text quantity value.
- Kept the add-to-cart feedback as the single `role="status"` announcement, so assistive technology and Playwright can identify it without strict-mode ambiguity.
- Updated the E2E quantity assertions to target the named quantity group.

No database schema, migration, dependency, route, or API changes.
