# Update 1.3 — Users & Permissions

## Scope

- Adds database-backed `Role`, `Permission`, `UserRole`, and `RolePermission` models.
- Adds the `User.isActive` account state.
- Seeds three built-in roles: `admin`, `cashier`, and `customer`.
- Enforces permission checks on the server for protected pages and APIs.
- Adds protected user listing, user creation, role assignment, user activation/deactivation, and role-matrix endpoints.
- Adds starter Arabic user-management and role-permission pages. The unified admin shell and navigation remain part of Update 1.4.

## Built-in role boundaries

- **Admin:** all permissions defined in this update.
- **Cashier:** POS sales, shifts, and limited catalog, stock, and customer access. No `finance.view` or `finance.manage` permission.
- **Customer:** storefront, own orders, and own profile only. No administration or finance permissions.

V1 assigns exactly one of the three built-in roles to each account. The normalized `UserRole` relation leaves room for later multi-role or custom-role requirements, but multi-role assignment and custom role creation are deliberately deferred.

## Security details

- Public account registration remains disabled on the public Better Auth handler.
- Managed accounts are created only through the server-only provisioning path after `users.manage` authorization.
- Passwords are passed through Better Auth's credential sign-up flow; application code does not store or hash plaintext passwords itself.
- Permission checks read current role grants from PostgreSQL on each protected request; role changes do not rely on stale client-side permissions.
- Deactivating a user revokes all existing sessions.
- The system refuses to deactivate or remove the Admin role from the last active Admin and refuses self-deactivation/self-role changes.
- Authorization failures return HTTP 403; missing/expired sessions return HTTP 401.

## Database

This update adds one Prisma migration. It extends the existing `nasq_retail` database; no second database is introduced. The migration seeds the three built-in roles and their initial permission matrix.

The first actual Admin account remains in Update 1.5, per the master implementation plan. Until then, role-management endpoints are protected and can be exercised by the test fixtures.

## Verification scope

- Unit tests for permission policy and strict request validation.
- PostgreSQL integration checks for the seeded role matrix, server-side Cashier finance denial, and inactive-user access rejection.
- Playwright checks that Cashier cannot access user administration APIs, Admin can read the user/role matrix and provision a user, and Customer cannot access the admin dashboard.
