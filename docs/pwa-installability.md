# PWA Installability — Update 1.6

## Scope

This update makes the existing Next.js application installable as a standalone web app on browsers and devices that support PWA installation.

Included:
- App Router manifest at `src/app/manifest.ts`.
- Required 192×192 and 512×512 PNG icons generated from the existing approved `public/brand-mark.svg` mark.
- 180×180 Apple Touch Icon and Apple web-app metadata.
- A non-intrusive install entry point in the public header and the dashboard header/mobile navigation.
- Native installation prompt handling only when the browser emits `beforeinstallprompt`.
- Alternative installation guidance for iOS Safari and browsers without the native prompt.
- Installed-state handling for the `appinstalled` event and standalone display mode.

Explicitly excluded by the project brief:
- Service Worker registration or implementation.
- Offline database or offline POS.
- Work-data caching, background sync, or offline transaction storage.

## Secure origin requirement

Production deployment must be served over HTTPS. `localhost` is an allowed secure development origin for local testing. The app code does not attempt to terminate TLS or force an HTTPS redirect because that must be configured at the production hosting/reverse-proxy layer.

Before production acceptance, enable the SSL certificate and HTTPS redirect in the hosting platform, then verify the deployed site and manifest over `https://`.

## Manual acceptance checklist

1. Open `/manifest.webmanifest`; confirm the app name, `start_url`, `scope`, `standalone` display mode, colors, and both required PNG icons.
2. Open each icon URL and confirm it returns a PNG with the declared dimensions.
3. On Chrome Android, verify the native installation flow appears when the browser determines the site is installable; use the in-page CTA to invoke it.
4. On Chrome/Edge desktop, verify native installation when that browser/platform supports it.
5. On iPhone/iPad Safari, use the in-page instructions: Share → Add to Home Screen.
6. Open the installed app and confirm standalone display mode is detected and the CTA changes to the installed state.
7. Open the normal site URL in a regular browser tab and confirm the site continues to work without installation.
8. Confirm no Service Worker, offline database, or work-data cache is introduced by this update.

The automated Playwright tests cover manifest and icon responses, browser fallback instructions, the iOS instruction branch, the `beforeinstallprompt` flow, and standalone-state handling. Physical installation and HTTPS production verification remain manual device/deployment checks.
