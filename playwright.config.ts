import { defineConfig } from "@playwright/test";

/**
 * End-to-end smoke tests (audit MIN-22). The `test:e2e` script has
 * existed since the scaffold; this config + the e2e/ specs make it
 * real. One-time setup on a new machine:
 *   pnpm exec playwright install chromium
 * The tests boot the production build on port 3101 (or reuse a
 * server already running there).
 */
export default defineConfig({
  testDir: "./e2e",
  timeout: 30_000,
  retries: 1,
  use: {
    baseURL: "http://localhost:3101",
  },
  webServer: {
    command: "pnpm build && pnpm start",
    port: 3101,
    env: { PORT: "3101" },
    reuseExistingServer: true,
    timeout: 240_000,
  },
});
