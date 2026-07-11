import { describe, expect, it } from "vitest";
import { buildIdealFaceLandmarks } from "../../test/fixtures.js";
import { computeSantingRatios, computeWuyanRatios } from "./index.js";

describe("computeSantingRatios", () => {
  it("returns three near-equal thirds for an ideal face", () => {
    const points = buildIdealFaceLandmarks();
    const ratios = computeSantingRatios(points);
    const byRef = Object.fromEntries(ratios.map((r) => [r.featureRef, r.value]));

    expect(byRef["santing.upper_ratio"]).toBeCloseTo(1 / 3, 2);
    expect(byRef["santing.middle_ratio"]).toBeCloseTo(1 / 3, 2);
    expect(byRef["santing.lower_ratio"]).toBeCloseTo(1 / 3, 2);
    expect(byRef["santing.balance_score"]).toBeGreaterThan(0.98);
  });

  it("sums the three court ratios to 1", () => {
    const points = buildIdealFaceLandmarks();
    const ratios = computeSantingRatios(points);
    const sum =
      (ratios.find((r) => r.featureRef === "santing.upper_ratio")?.value ?? 0) +
      (ratios.find((r) => r.featureRef === "santing.middle_ratio")?.value ?? 0) +
      (ratios.find((r) => r.featureRef === "santing.lower_ratio")?.value ?? 0);
    expect(sum).toBeCloseTo(1, 5);
  });

  it("throws on degenerate (zero-height) geometry instead of returning NaN", () => {
    const points = buildIdealFaceLandmarks();
    points[10] = points[152]!; // collapse foreheadTop onto chinBottom
    expect(() => computeSantingRatios(points)).not.toThrow();
    // still non-degenerate because glabella/noseBase differ; force true collapse:
    const flat = points.map(() => ({ x: 0.5, y: 0.5, z: 0 }));
    expect(() => computeSantingRatios(flat)).toThrow(RangeError);
  });
});

describe("computeWuyanRatios", () => {
  it("returns five near-equal fifths for an ideal face", () => {
    const points = buildIdealFaceLandmarks();
    const ratios = computeWuyanRatios(points);
    const byRef = Object.fromEntries(ratios.map((r) => [r.featureRef, r.value]));

    expect(byRef["wuyan.segment_a_ratio"]).toBeCloseTo(0.2, 2);
    expect(byRef["wuyan.eye_width_a_ratio"]).toBeCloseTo(0.2, 2);
    expect(byRef["wuyan.inter_eye_ratio"]).toBeCloseTo(0.2, 2);
    expect(byRef["wuyan.eye_width_b_ratio"]).toBeCloseTo(0.2, 2);
    expect(byRef["wuyan.segment_b_ratio"]).toBeCloseTo(0.2, 2);
    expect(byRef["wuyan.balance_score"]).toBeGreaterThan(0.98);
  });
});
