# NASQ Update 1.4 — Fix 01

## Purpose

Fixes Vitest integration-test startup. The `users-permissions.test.ts` suite imports a server-only authorization module. Next.js's `server-only` package intentionally throws when imported in a normal Node test environment. The production guard must remain active in the application build, but it should be replaced with a no-op in the Vitest integration configuration only.

## Apply

1. Extract this ZIP into the existing `nasq-retail` project root.
2. Merge the `tests` folder.
3. Replace `vitest.integration.config.ts` when prompted.
4. Do not replace `vitest.config.ts`, `package.json`, `package-lock.json`, `.env`, Prisma schema, migrations, or application source files.

## Commands

Run only:

```powershell
npm run test:integration
```

If it passes, Update 1.4's integration-test gate is clear. No `npm install`, Prisma command, migration, E2E run, or build is needed for this test-config-only fix.

## Safety

The alias exists only in `vitest.integration.config.ts`. It does not change Next.js production or development bundling and does not remove the application's `server-only` markers.
