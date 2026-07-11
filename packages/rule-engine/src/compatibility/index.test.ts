import { describe, expect, it } from "vitest";
import type { MeasuredFeature } from "@mianxiang/schema";
import {
  computeCompatibilitySignals,
  computeSantingBalanceSignal,
  computeTemperamentComplementSignal,
  computeWuxingCycleSignal,
} from "./index.js";

function feature(featureRef: string, value: number): MeasuredFeature {
  return { featureRef, value, label: featureRef, unit: "ratio", theoryBasis: "santing_wuyan" };
}

describe("computeWuxingCycleSignal", () => {
  it("scores same-element pairs as harmonious but not maximal", () => {
    const signal = computeWuxingCycleSignal("mu", "mu");
    expect(signal.signalScore).toBe(0.7);
    expect(signal.detail.relation).toBe("same_element");
  });

  it("scores a generation relation (木生火) as the highest signal", () => {
    const signal = computeWuxingCycleSignal("mu", "huo");
    expect(signal.signalScore).toBe(0.9);
    expect(signal.detail.relation).toBe("generation");
  });

  it("recognizes the generation relation symmetrically (火 generated-by 木)", () => {
    const signal = computeWuxingCycleSignal("huo", "mu");
    expect(signal.detail.relation).toBe("generation");
  });

  it("scores a restraint relation (木克土) as the lowest raw signal", () => {
    const signal = computeWuxingCycleSignal("mu", "tu");
    expect(signal.signalScore).toBe(0.4);
    expect(signal.detail.relation).toBe("restraint");
  });

  it("never produces a signalScore outside [0,1]", () => {
    const shapes = ["mu", "huo", "tu", "jin", "shui"] as const;
    for (const a of shapes) {
      for (const b of shapes) {
        const signal = computeWuxingCycleSignal(a, b);
        expect(signal.signalScore).toBeGreaterThanOrEqual(0);
        expect(signal.signalScore).toBeLessThanOrEqual(1);
      }
    }
  });
});

describe("computeSantingBalanceSignal", () => {
  it("scores identical santing proportions as perfectly balanced", () => {
    const featuresA = [feature("santing.upper_ratio", 0.33), feature("santing.middle_ratio", 0.34), feature("santing.lower_ratio", 0.33)];
    const featuresB = [feature("santing.upper_ratio", 0.33), feature("santing.middle_ratio", 0.34), feature("santing.lower_ratio", 0.33)];
    const signal = computeSantingBalanceSignal(featuresA, featuresB);
    expect(signal.signalScore).toBeCloseTo(1, 5);
  });

  it("throws when a required santing feature is missing rather than silently defaulting", () => {
    const featuresA = [feature("santing.upper_ratio", 0.33)];
    const featuresB = [feature("santing.upper_ratio", 0.33), feature("santing.middle_ratio", 0.34), feature("santing.lower_ratio", 0.33)];
    expect(() => computeSantingBalanceSignal(featuresA, featuresB)).toThrow(RangeError);
  });
});

describe("computeTemperamentComplementSignal", () => {
  it("scores identical angularity as maximal complement signal", () => {
    const featuresA = [feature("wuxing.jaw_angularity", 0.5)];
    const featuresB = [feature("wuxing.jaw_angularity", 0.5)];
    const signal = computeTemperamentComplementSignal(featuresA, featuresB);
    expect(signal.signalScore).toBeCloseTo(1, 5);
  });
});

describe("computeCompatibilitySignals", () => {
  it("returns all three required dimensions", () => {
    const featuresA = [
      feature("santing.upper_ratio", 0.33),
      feature("santing.middle_ratio", 0.34),
      feature("santing.lower_ratio", 0.33),
      feature("wuxing.jaw_angularity", 0.5),
    ];
    const featuresB = [
      feature("santing.upper_ratio", 0.32),
      feature("santing.middle_ratio", 0.35),
      feature("santing.lower_ratio", 0.33),
      feature("wuxing.jaw_angularity", 0.55),
    ];
    const signals = computeCompatibilitySignals("mu", "tu", featuresA, featuresB);
    expect(signals.map((s) => s.dimension).sort()).toEqual(["santing_balance", "temperament_complement", "wuxing_cycle"]);
  });
});
