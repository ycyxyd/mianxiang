import { expect, test } from "@playwright/test";

/** Registration + credits pages exist only on non-MP builds (conditional
 *  compilation) — these smokes run against the H5 build. uni-app renders
 *  custom elements (uni-button/uni-input), so disabled-state is asserted via
 *  the [disabled] attribute and text is typed into the inner native input. */

test.describe("account pages", () => {
  test("register page renders phone + code form with submit disabled", async ({ page }) => {
    await page.goto("/#/pages/account/register");

    await expect(page.locator(".register .title")).toBeVisible();
    await expect(page.locator(".field")).toHaveCount(2);
    await expect(page.locator(".code-button[disabled]")).toHaveCount(1);
    await expect(page.locator(".cta[disabled]")).toHaveCount(1);
  });

  test("register page enables code request only for a plausible CN phone", async ({ page }) => {
    await page.goto("/#/pages/account/register");

    const phoneInput = page.locator(".field input").first();
    await phoneInput.fill("12345");
    await expect(page.locator(".code-button[disabled]")).toHaveCount(1);

    await phoneInput.fill("13812345678");
    await expect(page.locator(".code-button[disabled]")).toHaveCount(0);
  });

  test("credits page shows balance card, SKUs, and surface-allowed channels", async ({ page }) => {
    await page.route("**/credits", (route) => route.fulfill({ json: { balance: 3 } }));
    await page.route("**/payments/options**", (route) =>
      route.fulfill({
        json: {
          surface: "web",
          channels: [
            { provider: "alipay", flow: "page" },
            { provider: "wechat_pay", flow: "h5" },
          ],
          skus: [
            { sku: "credits.single", credits: 1, amountCents: 990 },
            { sku: "credits.bundle5", credits: 5, amountCents: 3990 },
            { sku: "credits.bundle20", credits: 20, amountCents: 12900 },
          ],
        },
      }),
    );

    // Seed the persisted session BEFORE the SPA boots so the pinia store
    // picks the token up at creation time.
    await page.addInitScript(() => {
      localStorage.setItem("mx-token", "e2e-token");
      localStorage.setItem("mx-user-id", "00000000-0000-4000-8000-000000000001");
    });
    await page.goto("/#/pages/account/credits");

    await expect(page.locator(".balance-value")).toContainText("3");
    await expect(page.locator(".sku")).toHaveCount(3);
    await expect(page.locator(".sku").first()).toHaveClass(/active/);
    await expect(page.locator(".channels .cta")).toHaveCount(2);
    await expect(page.locator(".sku-price").first()).toContainText("¥9.90");
  });
});

test.describe("capture page palm add-on", () => {
  test("face capture page offers the optional palm slot", async ({ page }) => {
    await page.route("**/auth/guest", (route) =>
      route.fulfill({ json: { token: "e2e-token", userId: "00000000-0000-4000-8000-000000000001" } }),
    );
    await page.route("**/consent", (route) =>
      route.fulfill({ json: { consentRecordIds: { photo_processing: "00000000-0000-4000-8000-000000000002" } } }),
    );
    await page.goto("/");
    await page.locator(".consent-card .cta:not(.secondary-cta)").click();

    await expect(page.locator(".palm-addon .palm-title")).toBeVisible();
    await expect(page.locator(".palm-slot")).toBeVisible();
    // Analyze stays gated on the FACE photo only — the palm add-on is optional.
    await expect(page.locator(".capture .cta[disabled]")).toHaveCount(1);
  });
});
