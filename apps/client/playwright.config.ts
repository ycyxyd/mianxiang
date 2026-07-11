import { defineConfig, devices } from "@playwright/test";

/**
 * Two projects, per the testing strategy in the plan:
 *
 * - `ui-smoke`: runs against the built H5 bundle with the backend mocked at
 *   the network boundary (page.route) — verifies rendering, consent gating,
 *   and error-state UI without external services. Mocks are confined to
 *   test files, which the project's no-mock rule explicitly permits.
 *
 * - `full-stack`: drives the REAL pipeline (core-api + vision-service +
 *   Anthropic + storage). Requires E2E_FULL_STACK=1 plus a fully configured
 *   .env; specs skip with a clear configuration message otherwise, never
 *   fake a pass.
 */
export default defineConfig({
  testDir: "./e2e",
  timeout: 60_000,
  retries: 0,
  reporter: [["list"]],
  use: {
    baseURL: process.env.E2E_BASE_URL ?? "http://localhost:4173",
    ...devices["Pixel 7"],
    locale: "zh-CN",
  },
  projects: [
    {
      name: "ui-smoke",
      testMatch: /.*\.smoke\.spec\.ts/,
    },
    {
      name: "full-stack",
      testMatch: /.*\.fullstack\.spec\.ts/,
    },
  ],
  webServer: {
    command: "npx vite preview --outDir dist/build/h5 --port 4173 --strictPort",
    port: 4173,
    reuseExistingServer: true,
    timeout: 30_000,
  },
});
