# NASQ Update 1.4 — Fix 01 File Guide

| Path | Action | Purpose |
|---|---|---|
| `vitest.integration.config.ts` | Replace | Adds a test-only alias for `server-only`, so Node-based integration tests can import server modules. |
| `tests/helpers/server-only.ts` | New | No-op module used only by the Vitest integration configuration. |

No application runtime file, dependency, Prisma schema, migration, or environment variable is changed.
