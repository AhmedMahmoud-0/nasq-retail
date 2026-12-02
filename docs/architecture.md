# Nasq foundation architecture — Update 1.1

## Application shape

- One Next.js App Router application and one domain.
- The storefront, POS and ERP are route groups within the same application.
- One PostgreSQL data source is shared by all experiences.
- PostgreSQL is a local server managed through pgAdmin during development.
- Prisma ORM 7.10.1 uses the PostgreSQL driver adapter (`@prisma/adapter-pg`).

## Database connection

- `DATABASE_URL` is the single connection used by the application, Prisma CLI and the read-only PostgreSQL integration test.
- The project uses one local development database, created outside the project using PostgreSQL tools and pgAdmin.
- Credentials are stored only in the developer's `.env` file and are never committed.

## Code boundaries

- `src/app`: route entry points, layouts and route handlers.
- `src/modules`: domain-specific use-cases and data access.
- `src/components`: reusable UI components shared by domains.
- `src/server`: server-only infrastructure, errors, logging and database clients.
- `prisma`: database schema and migrations.

## Important invariants

- Never import the Prisma client from client components.
- Never commit `.env` or production secrets.
- The current PostgreSQL integration test is read-only and uses `DATABASE_URL`.
- Domain models are not added in Update 1.1; they belong to their planned updates after rules are reviewed.


## Authentication boundary (Update 1.2)

- Better Auth owns credential verification, password hashing, cookie-based sessions, expiry, and revocation.
- Prisma persists the Better Auth core models in the same PostgreSQL database as the application.
- Public sign-up is disabled in the production application instance. User provisioning and roles are defined in Updates 1.3 and 1.5.
- Server-rendered protected pages call `requirePageSession`; protected API handlers call `requireApiSession`.
- Authentication cookies remain HTTP-only and use Better Auth's secure production defaults. Do not expose session tokens to client code.
- The test-only Better Auth instance is isolated in `auth.test-config.ts`; its test utilities and enabled test sign-up are not imported by the application route.
