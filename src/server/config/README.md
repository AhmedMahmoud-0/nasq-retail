# Database connection configuration

- `DATABASE_URL` is the single PostgreSQL connection string used by the application, Prisma CLI and the read-only integration connection test.
- The local PostgreSQL database is created manually and managed through pgAdmin.
- Connection credentials are stored in `.env`; never commit that file or share its contents.
