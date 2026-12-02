# Update 1.6 — Fix 01

## Apply

1. Stop the running Next.js server.
2. Extract this patch into the existing `nasq-retail` project root.
3. Merge folders and replace the three listed files.
4. Do not run migrations or seed. This patch does not change the database, dependencies, or environment variables.

## What changed

- `tests/e2e/dashboard-layout.spec.ts`: scope the page heading assertion to `#dashboard-content`, because the shared dashboard header intentionally repeats the active page title.
- `src/components/pwa/install-app-cta.tsx`: distinguish accepting the browser prompt from confirmed installation. The UI shows a pending state after acceptance and changes to the installed state only after the browser emits `appinstalled` (or the app is opened in standalone mode).
- `tests/e2e/pwa-installability.spec.ts`: verify both stages of the native install flow.

## Commands

Run from the project root:

```powershell
npm run lint
npm run typecheck
npm run test:e2e
npm run build
```

No `db:migrate`, `db:seed`, or package installation is required.
