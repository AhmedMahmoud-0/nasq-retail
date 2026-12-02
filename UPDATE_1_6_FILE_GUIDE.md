# Update 1.6 — File Guide

| Path | Action | Purpose |
|---|---|---|
| `src/app/manifest.ts` | New | Next.js App Router PWA manifest. |
| `src/app/layout.tsx` | Replace | Add Apple Touch Icon and Apple web-app metadata while preserving current metadata and viewport. |
| `src/app/page.tsx` | Replace | Add a non-intrusive install CTA to the current public header. |
| `src/components/layout/dashboard-shell.tsx` | Replace | Add install CTA to desktop dashboard header and mobile navigation menu. |
| `src/components/pwa/install-app-cta.tsx` | New | Browser-native install prompt, iOS/manual guidance, installed-state handling. |
| `public/icons/icon-192x192.png` | New | Manifest icon, 192×192. |
| `public/icons/icon-512x512.png` | New | Manifest icon, 512×512. |
| `public/apple-touch-icon.png` | New | iOS/iPadOS Home Screen icon, 180×180. |
| `tests/e2e/pwa-installability.spec.ts` | New | Manifest, icon, fallback, iOS, native prompt, and standalone checks. |
| `docs/pwa-installability.md` | New | Scope and manual acceptance requirements. |
