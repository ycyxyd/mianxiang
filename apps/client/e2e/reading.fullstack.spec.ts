import path from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test } from "@playwright/test";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/**
 * Full-stack E2E: exercises the REAL pipeline — core-api, vision-service
 * (MediaPipe), Anthropic harness, storage. No mocks anywhere. Gated on
 * E2E_FULL_STACK=1 so the suite skips (with explicit guidance, never a
 * fake pass) unless the operator has brought up docker-compose and a fully
 * configured .env. Requires a consented real test portrait at
 * e2e/fixtures/portrait.jpg (see docs/testing-strategy.md for provenance).
 */
test.describe("full pipeline: photo → landmarks → harness → reading", () => {
  test.skip(
    process.env.E2E_FULL_STACK !== "1",
    "Set E2E_FULL_STACK=1 with docker-compose up and a configured .env (ANTHROPIC_API_KEY, storage credentials) to run the real end-to-end pipeline.",
  );

  test("a real photo produces a validated, positively-framed reading", async ({ page }) => {
    await page.goto("/");
    await page.locator(".consent-card .cta").click();
    await expect(page.locator(".capture .title")).toBeVisible();

    const [chooser] = await Promise.all([
      page.waitForEvent("filechooser"),
      page.locator(".actions .secondary").first().click(),
    ]);
    await chooser.setFiles(path.join(__dirname, "fixtures", "portrait.jpg"));

    await page.locator(".capture .cta").click();

    // The harness round-trip (vision + up to 3 Anthropic attempts) can take a while.
    await expect(page.locator(".summary-card")).toBeVisible({ timeout: 120_000 });
    await expect(page.locator(".trait-card").first()).toBeVisible();

    // Every trait must show its feature citation — the explainability requirement.
    const refs = page.locator(".trait-refs");
    expect(await refs.count()).toBeGreaterThanOrEqual(3);
  });
});
