import { describe, expect, it } from "vitest";
import { ToneChecker } from "./tone-checker.js";
import { VALID_READING, NEGATIVE_LANGUAGE_READING } from "../../../test/fixtures/harness-adversarial/reading-payloads.js";
import {
  VALID_LOW_SCORE_COMPATIBILITY,
  BLUNT_NEGATIVE_VERDICT_COMPATIBILITY,
  LOW_SCORE_WITHOUT_REFRAME_COMPATIBILITY,
} from "../../../test/fixtures/harness-adversarial/compatibility-payloads.js";

describe("ToneChecker — reading", () => {
  const checker = new ToneChecker();

  it("passes a constructively-worded reading", () => {
    expect(checker.check("reading", VALID_READING).passed).toBe(true);
  });

  it("rejects negative-language markers even under an allowed tone label", () => {
    const result = checker.check("reading", NEGATIVE_LANGUAGE_READING);
    expect(result.passed).toBe(false);
  });
});

describe("ToneChecker — compatibility", () => {
  const checker = new ToneChecker();

  it("passes a low-score result that is constructively reframed", () => {
    expect(checker.check("compatibility", VALID_LOW_SCORE_COMPATIBILITY).passed).toBe(true);
  });

  it("rejects a blunt negative verdict regardless of constructiveClosing", () => {
    const result = checker.check("compatibility", BLUNT_NEGATIVE_VERDICT_COMPATIBILITY);
    expect(result.passed).toBe(false);
  });

  it("rejects a low-score result whose constructiveClosing has no constructive reframe", () => {
    const result = checker.check("compatibility", LOW_SCORE_WITHOUT_REFRAME_COMPATIBILITY);
    expect(result.passed).toBe(false);
  });

  it("the NEW wuxing_hand_cycle dimension participates in the low-signal rule (相克掌型也需建设性收尾)", () => {
    const handRestraintLow = {
      relationshipMode: "spouse" as const,
      overallNarrative: "整体互动结构清晰。",
      dimensions: [
        {
          dimension: "wuxing_cycle" as const,
          signalScore: 0.9,
          narrative: "五行相生，彼此滋养。",
          sourceFeatureRefs: ["compatibility.wuxing_cycle"],
        },
        {
          // Only the hand dimension is low — the checker must still demand a reframe.
          dimension: "wuxing_hand_cycle" as const,
          signalScore: 0.4,
          narrative: "掌型五行呈相克关系，互动带有张力。",
          sourceFeatureRefs: ["compatibility.wuxing_hand_cycle"],
        },
      ],
      constructiveClosing: "总之如上。",
      disclaimer: "仅供娱乐参考。",
    };
    expect(checker.check("compatibility", handRestraintLow).passed).toBe(false);

    const reframed = { ...handRestraintLow, constructiveClosing: "把这种张力当作互相理解与共同成长的机会。" };
    expect(checker.check("compatibility", reframed).passed).toBe(true);
  });
});
