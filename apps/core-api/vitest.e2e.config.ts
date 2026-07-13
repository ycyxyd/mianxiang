import { defineConfig } from "vitest/config";

/** HTTP-level E2E: boots the real Nest app against the local docker
 *  Postgres/Redis (docker compose up -d postgres redis). Kept out of the
 *  default `pnpm test` run because it needs those services. */
export default defineConfig({
  test: {
    include: ["test/e2e/**/*.e2e.test.ts"],
    environment: "node",
    testTimeout: 30_000,
    hookTimeout: 60_000,
  },
});
