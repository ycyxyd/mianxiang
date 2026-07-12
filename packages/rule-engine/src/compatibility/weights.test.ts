import { describe, expect, it } from "vitest";
import {
  computeWeightedOverallSignal,
  computeWuxingHandCycleSignal,
  RELATIONSHIP_MODE_WEIGHTS,
  type CompatibilitySignal,
} from "./index.js";

const signal = (dimension: CompatibilitySignal["dimension"], score: number): CompatibilitySignal => ({
  dimension,
  signalScore: score,
  sourceFeatureRefs: ["x.y"],
  detail: {},
});

describe("computeWuxingHandCycleSignal", () => {
  it("scores generation pairs 0.9 on the shared element cycle (水生木)", () => {
    const result = computeWuxingHandCycleSignal("shui", "mu");
    expect(result.dimension).toBe("wuxing_hand_cycle");
    expect(result.signalScore).toBe(0.9);
    expect(result.sourceFeatureRefs).toEqual(["palm.hand_shape"]);
  });

  it("scores restraint pairs 0.4 (金克木)", () => {
    expect(computeWuxingHandCycleSignal("jin", "mu").signalScore).toBe(0.4);
  });
});

describe("RELATIONSHIP_MODE_WEIGHTS", () => {
  it("every mode's weights sum to 1 across all four dimensions", () => {
    for (const [mode, weights] of Object.entries(RELATIONSHIP_MODE_WEIGHTS)) {
      const sum = Object.values(weights).reduce((a, b) => a + b, 0);
      expect(sum, `weights for ${mode}`).toBeCloseTo(1, 9);
    }
  });
});

describe("computeWeightedOverallSignal", () => {
  const faceOnly = [
    signal("wuxing_cycle", 0.9),
    signal("santing_balance", 0.6),
    signal("temperament_complement", 0.3),
  ];

  it("renormalizes weights when the hand dimension is absent", () => {
    const { overallScore, appliedWeights } = computeWeightedOverallSignal("spouse", faceOnly);
    // spouse: 0.4/0.2/0.2 renormalized over 0.8 → 0.5/0.25/0.25
    expect(appliedWeights.wuxing_cycle).toBeCloseTo(0.5, 9);
    expect(overallScore).toBeCloseTo(0.5 * 0.9 + 0.25 * 0.6 + 0.25 * 0.3, 9);
  });

  it("weights temperament highest for colleagues but the element cycle highest for spouses", () => {
    const tenseElements = [
      signal("wuxing_cycle", 0.4),
      signal("santing_balance", 0.5),
      signal("temperament_complement", 0.9),
    ];
    const colleague = computeWeightedOverallSignal("colleague", tenseElements).overallScore;
    const spouse = computeWeightedOverallSignal("spouse", tenseElements).overallScore;
    expect(colleague).toBeGreaterThan(spouse);
  });

  it("includes the hand dimension when both people supplied palms", () => {
    const withHands = [...faceOnly, signal("wuxing_hand_cycle", 0.7)];
    const { appliedWeights } = computeWeightedOverallSignal("friend", withHands);
    expect(appliedWeights.wuxing_hand_cycle).toBeCloseTo(0.2, 9);
    expect(Object.values(appliedWeights).reduce((a, b) => a + b, 0)).toBeCloseTo(1, 9);
  });

  it("rejects an empty signal list", () => {
    expect(() => computeWeightedOverallSignal("friend", [])).toThrow(RangeError);
  });
});
