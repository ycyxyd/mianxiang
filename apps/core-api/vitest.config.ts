import { defineConfig } from "vitest/config";

/** Unit-test run (`pnpm test`): everything EXCEPT test/e2e — the HTTP E2E
 *  suite needs live docker Postgres/Redis and runs via `pnpm test:e2e`
 *  (vitest.e2e.config.ts). Without this exclusion the default glob would
 *  pull the e2e specs into environments that have no services. */
export default defineConfig({
  test: {
    environment: "node",
    exclude: ["**/node_modules/**", "**/dist/**", "test/e2e/**"],
  },
});
