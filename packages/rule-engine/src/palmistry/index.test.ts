import { describe, expect, it } from "vitest";
import { buildHandLandmarks } from "../../test/fixtures.js";
import { buildPalmLineFeatures, computePalmFeatures } from "./index.js";

describe("computePalmFeatures", () => {
  it("measures exact ratios from a synthetic hand with known proportions", () => {
    const points = buildHandLandmarks({
      aspectRatio: 1.08,
      fingerPalmRatio: 0.8,
      digitRatio2d4d: 0.95,
      pinkyRingRatio: 0.8,
      thumbPalmRatio: 0.68,
    });
    const features = computePalmFeatures(points, "right");

    const value = (ref: string) => features.measurements.find((m) => m.featureRef === ref)?.value;
    expect(value("palm.aspect_ratio")).toBeCloseTo(1.08, 6);
    expect(value("palm.finger_palm_ratio")).toBeCloseTo(0.8, 6);
    expect(value("palm.digit_ratio_2d4d")).toBeCloseTo(0.95, 6);
    expect(value("palm.pinky_ring_ratio")).toBeCloseTo(0.8, 6);
    expect(value("palm.thumb_palm_ratio")).toBeCloseTo(0.68, 6);
    expect(features.handedness).toBe("right");
  });

  it("classifies a square palm with even fingers as 金形手 (jin)", () => {
    const points = buildHandLandmarks({ aspectRatio: 1.08, fingerPalmRatio: 0.8 });
    const features = computePalmFeatures(points, "left");
    expect(features.handShape).toBe("jin");
    expect(features.shapeConfidence).toBeGreaterThan(0.3);
  });

  it("classifies a long palm with long fingers as 木形手 (mu)", () => {
    const points = buildHandLandmarks({ aspectRatio: 1.4, fingerPalmRatio: 0.88 });
    expect(computePalmFeatures(points, "right").handShape).toBe("mu");
  });

  it("classifies a thick square palm with short fingers as 土形手 (tu)", () => {
    const points = buildHandLandmarks({ aspectRatio: 1.02, fingerPalmRatio: 0.68 });
    expect(computePalmFeatures(points, "right").handShape).toBe("tu");
  });

  it("rejects degenerate geometry instead of emitting fabricated ratios", () => {
    const collapsed = Array.from({ length: 21 }, () => ({ x: 0.5, y: 0.5, z: 0 }));
    expect(() => computePalmFeatures(collapsed, "right")).toThrow(RangeError);
  });
});

describe("buildPalmLineFeatures", () => {
  it("emits length+clarity only for detected lines — never fabricated values", () => {
    const features = buildPalmLineFeatures([
      { line: "life", detected: true, lengthRatio: 0.82, clarityScore: 0.7 },
      { line: "fate", detected: false, lengthRatio: 0, clarityScore: 0 },
    ]);

    const refs = features.map((f) => f.featureRef);
    expect(refs).toContain("palm.life_line_detected");
    expect(refs).toContain("palm.life_line_length");
    expect(refs).toContain("palm.life_line_clarity");
    expect(refs).toContain("palm.fate_line_detected");
    expect(refs).not.toContain("palm.fate_line_length");
    expect(refs).not.toContain("palm.fate_line_clarity");

    expect(features.find((f) => f.featureRef === "palm.fate_line_detected")?.value).toBe(0);
    expect(features.find((f) => f.featureRef === "palm.life_line_length")?.value).toBeCloseTo(0.82);
  });
});
