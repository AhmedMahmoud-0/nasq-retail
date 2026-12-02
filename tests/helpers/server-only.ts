/**
 * Vitest-only replacement for Next.js's `server-only` marker.
 *
 * The marker is enforced by the Next.js bundler in application builds. Node-based
 * integration tests intentionally exercise server modules directly, so the marker
 * must be a no-op in this test environment only.
 */
export {};
