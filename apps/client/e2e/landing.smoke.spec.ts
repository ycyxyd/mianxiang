import { expect, test } from "@playwright/test";

/**
 * UI smoke suite: backend mocked at the network boundary (permitted in test
 * files). Verifies the landing page's banner/slider, consent flow gating,
 * and the configuration_required error state — the three UI behaviors the
 * plan's Phase 1/2 exit criteria call out.
 */

test.describe("landing page", () => {
  test("renders hero, banner slides, and consent card", async ({ page }) => {
    await page.goto("/");

    await expect(page.locator(".hero-title")).toContainText("面相");
    await expect(page.locator(".banner")).toBeVisible();
    await expect(page.locator(".slide-title").first()).toBeVisible();
    await expect(page.locator(".consent-card .cta:not(.secondary-cta)")).toBeVisible();
  });

  test("consent CTA creates a guest session + consent, then navigates to capture", async ({ page }) => {
    await page.route("**/auth/guest", (route) =>
      route.fulfill({ json: { token: "e2e-token", userId: "00000000-0000-4000-8000-000000000001" } }),
    );
    await page.route("**/consent", (route) =>
      route.fulfill({
        json: { consentRecordIds: { photo_processing: "00000000-0000-4000-8000-000000000002" } },
      }),
    );

    await page.goto("/");
    await page.locator(".consent-card .cta:not(.secondary-cta)").click();

    await expect(page.locator(".capture .title")).toBeVisible();
  });

  test("shows the configuration-required state instead of a fake success", async ({ page }) => {
    await page.route("**/auth/guest", (route) =>
      route.fulfill({
        status: 503,
        json: {
          error: "configuration_required",
          provider: "anthropic",
          message: "anthropic is not configured. Set ANTHROPIC_API_KEY.",
        },
      }),
    );

    await page.goto("/");
    await page.locator(".consent-card .cta:not(.secondary-cta)").click();

    await expect(page.locator(".consent-card .error")).toBeVisible();
    await expect(page.locator(".capture")).toHaveCount(0);
  });
});
