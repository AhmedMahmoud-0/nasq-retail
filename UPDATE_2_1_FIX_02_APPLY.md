UPDATE 2.1 — Fix 02

1) Stop the dashboard layout from rendering for accounts without `dashboard.view`.
   Customer accounts are redirected to `/forbidden` before the dashboard shell and
   child page are streamed. Existing per-page and API permission checks remain.

Apply:
- Stop the development server.
- Extract this ZIP at the root of `C:\Users\PC\nasq-retail`.
- Replace `src/app/dashboard/layout.tsx`.

Then run:

    npm run lint
    npm run typecheck
    npm run test:e2e
    npm run build

No database migration, seed, or dependency installation is required.
