import { expect, test } from "@playwright/test";

/** Rendering smokes for the combined face+palm (手面相合参) outputs — seeded
 *  through storage before the SPA boots, same pattern as the low-score spec. */

test("reading page renders a combined reading incl. the palm-based trait", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem(
      "mx-last-reading",
      JSON.stringify({
        readingId: "r-combined",
        status: "succeeded",
        output: {
          summary: "整体呈现稳健而有韧性的特质组合。",
          traits: [
            {
              title: "沉稳的行动节奏",
              narrative: "中停比例显示出你在行动前习惯充分权衡。",
              tone: "strength",
              sourceFeatureRefs: ["santing.middle_ratio"],
              theoryBasis: "santing_wuyan",
            },
            {
              title: "手面相互为印证的行动力",
              narrative: "掌型的指掌比例与面部中停呼应，共同指向踏实的执行风格。",
              tone: "strength",
              sourceFeatureRefs: ["palm.finger_palm_ratio", "santing.middle_ratio"],
              theoryBasis: "wuxing_hand",
            },
            {
              title: "值得投入的表达练习",
              narrative: "练习更柔和的表达方式，是一个成长空间。",
              tone: "growth_area",
              sourceFeatureRefs: ["wuxing.jaw_angularity"],
              theoryBasis: "wuxing",
            },
          ],
          disclaimer: "本内容仅供娱乐与自我认识参考。",
        },
      }),
    );
  });
  await page.goto("/#/pages/reading/reading");

  await expect(page.locator(".trait-card")).toHaveCount(3);
  const palmTrait = page.locator(".trait-card", { hasText: "手面相互为印证" });
  await expect(palmTrait).toBeVisible();
  // The citable refs line must surface the palm featureRef to the user.
  await expect(palmTrait.locator(".trait-refs")).toContainText("palm.finger_palm_ratio");
});

test("compatibility result renders all four dimensions incl. 掌型互动", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem(
      "mx-last-compatibility",
      JSON.stringify({
        reportId: "r-hand",
        status: "succeeded",
        output: {
          relationshipMode: "spouse",
          overallNarrative: "五行相生为主的互动结构。",
          dimensions: [
            { dimension: "wuxing_cycle", signalScore: 0.9, narrative: "n", sourceFeatureRefs: ["compatibility.wuxing_cycle"] },
            { dimension: "santing_balance", signalScore: 0.7, narrative: "n", sourceFeatureRefs: ["compatibility.santing_balance"] },
            { dimension: "temperament_complement", signalScore: 0.6, narrative: "n", sourceFeatureRefs: ["compatibility.temperament_complement"] },
            { dimension: "wuxing_hand_cycle", signalScore: 0.7, narrative: "掌型同气相求。", sourceFeatureRefs: ["compatibility.wuxing_hand_cycle"] },
          ],
          constructiveClosing: "彼此理解与包容，会让默契不断加深。",
          disclaimer: "仅供娱乐参考。",
        },
      }),
    );
  });
  await page.goto("/#/pages/compatibility/result");

  await expect(page.locator(".dim-card")).toHaveCount(4);
  await expect(page.locator(".dim-title", { hasText: "掌型互动" })).toBeVisible();
  // spouse mode renders the 伴 seal
  await expect(page.locator(".overall-seal")).toContainText("伴");
});
