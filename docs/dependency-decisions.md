# Dependency decisions — Update 1.1

## ESLint 10 without Next's aggregate preset

`eslint-config-next` is not included in this starter. The project uses the Next.js ESLint plugin directly, together with `typescript-eslint` and `eslint-plugin-react-hooks`, with the exact versions pinned in `package.json`.

`.npmrc` sets `strict-peer-deps=true`, so incompatible peer ranges cannot be silently overridden.

## Prisma 7

Prisma 7.10.1, `@prisma/client` 7.10.1 and `@prisma/adapter-pg` 7.10.1 are pinned together. Prisma 7 uses the PostgreSQL driver adapter and connects to the local PostgreSQL server through `DATABASE_URL`.

## React type alignment

The React type packages are pinned to a compatible pair matching the React 19.3 runtime:

- `@types/react@19.3.3`
- `@types/react-dom@19.3.0`

The same exact versions are declared in root devDependencies and npm overrides. This prevents npm from selecting mismatched React and React DOM type packages in the Prisma tooling dependency graph.

## Database setup

The PostgreSQL server and the single development database are created and managed locally through PostgreSQL and pgAdmin. The project does not provision, install, or run a database server.
