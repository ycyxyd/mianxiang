import { expect, test } from "@playwright/test";

/** Two-person compatibility flow smoke: backend mocked at the network
 *  boundary. Verifies slot UI, mode toggle, and that a low-score report
 *  still renders the constructive closing — the product's core
 *  positive-framing requirement, asserted at the UI level. */

const CONSENT_ROUTES = (page: import("@playwright/test").Page) =>
  Promise.all([
    page.route("**/auth/guest", (route) =>
      route.fulfill({ json: { token: "e2e-token", userId: "00000000-0000-4000-8000-000000000001" } }),
    ),
    page.route("**/consent", (route) =>
      route.fulfill({ json: { consentRecordIds: { photo_processing: "00000000-0000-4000-8000-000000000002" } } }),
    ),
  ]);

test.describe("compatibility flow", () => {
  test("landing secondary CTA reaches the two-slot matching page", async ({ page }) => {
    await CONSENT_ROUTES(page);
    await page.goto("/");
    await page.locator(".consent-card .secondary-cta").click();

    await expect(page.locator(".compat .title")).toBeVisible();
    await expect(page.locator(".slot")).toHaveCount(2);
    await expect(page.locator(".mode")).toHaveCount(2);
  });

  test("mode toggle switches between romantic and friendship", async ({ page }) => {
    await CONSENT_ROUTES(page);
    await page.goto("/");
    await page.locator(".consent-card .secondary-cta").click();

    const friendship = page.locator(".mode").nth(1);
    await expect(friendship).toHaveClass(/active/);

    await page.locator(".mode").nth(0).click();
    await expect(page.locator(".mode").nth(0)).toHaveClass(/active/);
    await expect(friendship).not.toHaveClass(/active/);
  });

  test("a low-score report renders dimensions AND the constructive closing", async ({ page }) => {
    await CONSENT_ROUTES(page);
    await page.goto("/");
    await page.locator(".consent-card .secondary-cta").click();

    // Seed the result storage directly and open the result page — the
    // upload path needs real file choosers which the fullstack suite covers.
    await page.evaluate(() => {
      localStorage.setItem(
        "mx-last-compatibility",
        JSON.stringify({
          reportId: "r1",
          status: "succeeded",
          output: {
            relationshipMode: "friendship",
            overallNarrative: "你们的五行呈现相克关系，带来独特的互动张力。",
            dimensions: [
              {
                dimension: "wuxing_cycle",
                signalScore: 0.4,
                narrative: "相克关系也意味着彼此激发成长。",
                sourceFeatureRefs: ["compatibility.wuxing_cycle"],
              },
            ],
            constructiveClosing: "用心理解与包容，差异往往能转化为共同成长的机会。",
            disclaimer: "本内容仅供娱乐参考。",
          },
        }),
      );
    });
    await page.goto("/#/pages/compatibility/result");

    await expect(page.locator(".overall-card")).toBeVisible();
    await expect(page.locator(".dim-card")).toHaveCount(1);
    await expect(page.locator(".dim-score")).toContainText("40%");
    await expect(page.locator(".closing-card .closing-text")).toContainText("共同成长");
  });
});
