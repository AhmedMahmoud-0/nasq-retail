# Nasq Update 6.1 — Fix 02

## Files
Replace this file in the project:
- `src/components/storefront/storefront-catalog-view.tsx`

## Change
`actionPath` is now typed as `string` because it is also used as the HTML form action and receives the dynamic `/shop/category/${slug}` path from the category route. Pagination URL construction remains explicitly typed as Next.js `Route` at the `Link` boundary.

## Apply
Extract this archive into the project root and overwrite the existing file.

No database migration, Prisma schema, package, or configuration changes are required.
