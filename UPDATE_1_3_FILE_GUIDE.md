# Update 1.3 — File Guide

## Replace

| Path | Reason |
|---|---|
| `prisma/schema.prisma` | Adds `isActive`, `Role`, `Permission`, `UserRole`, and `RolePermission`. |
| `src/server/auth/auth-options.ts` | Sets the credential password length policy and internal no-session provisioning option. |
| `src/server/auth/session.ts` | Rejects inactive users and adds server-side page/API permission guards. |
| `src/app/dashboard/page.tsx` | Requires `dashboard.view`. |
| `tests/e2e/authentication.spec.ts` | Assigns the Cashier role to authenticated dashboard test users. |

## New

- `prisma/migrations/20261201150000_add_users_permissions/migration.sql`
- `src/modules/users/permissions.ts`
- `src/modules/users/authorization.ts`
- `src/modules/users/validation.ts`
- `src/modules/users/user-management.ts`
- `src/server/auth/provisioning-auth.ts`
- `src/server/http/request-body.ts`
- `src/app/api/admin/users/route.ts`
- `src/app/api/admin/users/[userId]/roles/route.ts`
- `src/app/api/admin/users/[userId]/status/route.ts`
- `src/app/api/admin/roles/route.ts`
- `src/app/dashboard/users/page.tsx`
- `src/app/dashboard/roles/page.tsx`
- `src/app/forbidden/page.tsx`
- `src/components/users/users-management.tsx`
- `tests/helpers/role-fixtures.ts`
- `tests/e2e/permissions.spec.ts`
- `tests/unit/users-permissions-policy.test.ts`
- `tests/unit/users-permissions-validation.test.ts`
- `tests/integration/users-permissions.test.ts`
- `docs/users-permissions.md`
- `UPDATE_1_3_APPLY.md`
- `UPDATE_1_3_FILE_GUIDE.md`
- `UPDATE_1_3_SUMMARY.txt`
