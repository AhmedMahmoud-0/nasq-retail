# Update 1.6 — PWA Installability

## Apply

1. Stop the running Next.js development server.
2. Extract this patch into the existing `nasq-retail` project root.
3. Merge the folders and replace the listed files when prompted.
4. Do not change `.env`, Prisma schema, migrations, database contents, or package dependencies for this update.
5. Start the checks below from the project root.

## Commands

```powershell
npm run lint
npm run typecheck
npm run test:unit
npm run test:integration
npm run test:e2e
npm run build
```

No database migration, seed, new package installation, or environment variable is required.

## Files in this patch

- `src/app/manifest.ts` — Next.js App Router web manifest.
- `src/app/layout.tsx` — Apple Touch Icon metadata and Apple web-app metadata.
- `src/app/page.tsx` — install entry point in the public header.
- `src/components/layout/dashboard-shell.tsx` — install entry point in the desktop header and mobile navigation.
- `src/components/pwa/install-app-cta.tsx` — native prompt, platform fallback guidance, and installed state.
- `public/icons/icon-192x192.png` and `public/icons/icon-512x512.png` — required PWA icons.
- `public/apple-touch-icon.png` — Apple Touch Icon.
- `tests/e2e/pwa-installability.spec.ts` — automated installability checks.
- `docs/pwa-installability.md` — implementation notes and manual acceptance checklist.

## HTTPS and manual installation checks

PWA installation in production requires HTTPS. Enable SSL and HTTPS redirect in the production hosting platform before the final physical-device acceptance test. See `docs/pwa-installability.md`.

This update intentionally does not add a Service Worker, offline database, offline POS, or cache for work data.
