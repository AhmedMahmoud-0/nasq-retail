# Update 2.1 — File guide

| Path | Purpose |
|---|---|
| `prisma/schema.prisma` | Category model, parent-child self relation, hierarchy/order/status/image metadata. |
| `prisma/migrations/20261201200000_add_categories/migration.sql` | Creates Category, its indexes and foreign key, plus database checks for self-parenting, sort order, and image metadata/size. |
| `src/modules/catalog/validation.ts` | Strict create/update payload validation. |
| `src/modules/catalog/category-management.ts` | Server-side category use-cases, hierarchy rules, ordering, and audit logging. |
| `src/modules/catalog/image-validation.ts` | 3 MiB limit and PNG/JPEG/WebP signature validation. |
| `src/modules/catalog/types.ts` | Client-safe category DTO. |
| `src/app/api/admin/categories/` | Admin-only list and create endpoints. |
| `src/app/api/admin/categories/[categoryId]/` | Admin-only update endpoint. |
| `src/app/api/admin/categories/[categoryId]/image/` | Admin-only upload/remove endpoint. |
| `src/app/api/catalog/categories/[categoryId]/image/route.ts` | Public image bytes endpoint. |
| `src/app/dashboard/categories/page.tsx` | Permission-protected page. |
| `src/components/catalog/categories-management.tsx` | Arabic RTL category editor/list. |
| `src/modules/users/navigation.ts` | Adds Categories navigation for `catalog.manage`. |
| `src/components/layout/dashboard-shell.tsx` | Category folder icon in navigation. |
| `tests/unit/` | Payload and image signature tests. |
| `tests/integration/categories.test.ts` | Database hierarchy, ordering, status and audit tests. |
| `tests/e2e/categories.spec.ts` | Admin workflow and non-admin access tests. |
