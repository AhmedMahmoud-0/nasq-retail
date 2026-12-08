# Nasq — Update 5.2 Fix 03: Assert rendered cart quantity by text

## File to replace
- `tests/e2e/pos-interface.spec.ts`

## Change
The cart quantity is rendered as text inside the accessible quantity group. The E2E test now asserts the exact rendered text (`2`, then `4`) using Playwright's `getByText` instead of assuming that the text must be a `span` element. This avoids coupling the test to a specific HTML tag while continuing to verify the actual displayed quantity.

Keep Update 5.2 and Fix 01/Fix 02 changes in place; this ZIP replaces only the E2E test file.
