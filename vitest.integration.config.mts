import { defineConfig } from "vitest/config";

// Integration suite (audit §7 recommendation): runs the real services
// against a real, throwaway PostgreSQL (embedded-postgres) with all
// migrations applied and the seed loaded. Kept apart from `pnpm test`
// (unit, DB-free) — run with `pnpm test:integration`.
export default defineConfig({
  resolve: {
    alias: {
      "@": new URL("./src", import.meta.url).pathname,
    },
  },
  test: {
    environment: "node",
    include: ["tests/integration/**/*.itest.ts"],
    globalSetup: ["tests/integration/global-setup.ts"],
    fileParallelism: false,
    testTimeout: 60_000,
    hookTimeout: 180_000,
  },
});
