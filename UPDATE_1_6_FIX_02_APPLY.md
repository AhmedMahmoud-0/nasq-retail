# Update 1.6 — Fix 02

## Apply

1. Stop the running Next.js server.
2. Extract this patch into the existing `nasq-retail` project root.
3. Merge folders and replace the listed files.
4. Do not run migrations, seed, install packages, or modify `.env`.

## What changed

- `src/components/layout/dashboard-shell.tsx`: dashboard navigation entries use native same-origin links. This avoids relying on a client-router transition for protected admin routes; authentication and authorization remain enforced by the server route on every request. Brand links remain Next.js links.
- `src/components/pwa/install-app-cta.tsx`: replaced the external-store snapshot implementation with an explicit subscribed state store. Browser prompt acceptance now reliably renders the pending status, while only `appinstalled` or standalone mode renders the installed state. Event listeners are registered from effects and cleaned up when the last CTA unmounts.
- `tests/e2e/business-settings.spec.ts`: checks the settings link target and scopes page headings to the main content, avoiding the repeated title in the shared header.
- `tests/e2e/pwa-installability.spec.ts`: waits for the client install control to mount before dispatching the synthetic browser event.

## Commands

Run from the project root:

```powershell
npm run lint
npm run typecheck
npm run test:e2e
npm run build
```
