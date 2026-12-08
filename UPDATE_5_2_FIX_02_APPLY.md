# Nasq — Update 5.2 Fix 02: Scope POS page-heading assertions

## File to replace
- `tests/e2e/pos-interface.spec.ts`

## Change
The POS screen title is rendered both in the shared dashboard banner and in the POS page content. The E2E assertion now scopes both POS heading checks to `#dashboard-content`, targeting the actual page content and avoiding Playwright strict-mode ambiguity.

This is a test-locator correction only. It does not change the POS UI, permissions, cart behavior, APIs, database schema, migrations, or dependencies.

## Apply
Extract this ZIP at the project root and allow it to replace the listed test file. Keep the prior Update 5.2 Fix 01 changes in place.
