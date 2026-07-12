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
  test("landing secondary CTA reaches the two-slot matching page with the relationship picker", async ({ page }) => {
    await CONSENT_ROUTES(page);
    await page.goto("/");
    await page.locator(".consent-card .secondary-cta").click();

    await expect(page.locator(".compat .title")).toBeVisible();
    await expect(page.locator(".slot")).toHaveCount(2);
    // Optional palm pair for the 掌型互动 dimension
    await expect(page.locator(".palm-mini")).toHaveCount(2);
    // 新认识/朋友/同事/同学/恋人/夫妻/兄弟姐妹 — all seven declared relations
    await expect(page.locator(".mode")).toHaveCount(7);
    await expect(page.locator(".mode-prompt")).toBeVisible();
  });

  test("relationship picker defaults to friend and switches exclusively", async ({ page }) => {
    await CONSENT_ROUTES(page);
    await page.goto("/");
    await page.locator(".consent-card .secondary-cta").click();

    const friend = page.locator(".mode").nth(1); // order: 初/友/同/学/恋/伴/亲
    await expect(friend).toHaveClass(/active/);

    const spouse = page.locator(".mode").nth(5);
    await spouse.click();
    await expect(spouse).toHaveClass(/active/);
    await expect(friend).not.toHaveClass(/active/);
    await expect(page.locator(".mode.active")).toHaveCount(1);
  });

  test("a low-score report renders dimensions AND the constructive closing", async ({ page }) => {
    // Seed the result storage BEFORE the SPA boots (deterministic under
    // parallel workers) and open the result page directly — the upload path
    // needs real file choosers which the fullstack suite covers.
    await page.addInitScript(() => {
      localStorage.setItem(
        "mx-last-compatibility",
        JSON.stringify({
          reportId: "r1",
          status: "succeeded",
          output: {
            relationshipMode: "friend",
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
