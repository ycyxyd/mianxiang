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
});
