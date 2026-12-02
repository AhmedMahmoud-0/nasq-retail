import { defineConfig, devices } from "@playwright/test";

// Run E2E against the production server to avoid dev-server RSC streaming instability.
const baseURL = process.env.PLAYWRIGHT_BASE_URL ?? "http://localhost:3000";

export default defineConfig({
  testDir: "./tests/e2e",
  // E2E tests share one local PostgreSQL database and create/delete users.
  // Running files concurrently caused cross-test pressure and unstable RSC navigation.
  fullyParallel: false,
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 2 : 0,
  reporter: process.env.CI ? "github" : "list",
  use: {
    baseURL,
    trace: "retain-on-failure",
    ...devices["Desktop Chrome"],
  },
  webServer: {
    command: "npm run start",
    url: baseURL,
    // Playwright must launch the server with NASQ_E2E_TEST_MODE enabled.
    reuseExistingServer: false,
    timeout: 120_000,
    env: {
      ...process.env,
      BETTER_AUTH_URL: baseURL,
      NASQ_E2E_TEST_MODE: "1",
    },
  },
});
