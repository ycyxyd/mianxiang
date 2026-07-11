import { describe, expect, it } from "vitest";
import { buildIdealFaceLandmarks } from "../../test/fixtures.js";
import { computeWuxingFeatures } from "./index.js";

const VALID_SHAPES = ["jin", "mu", "shui", "huo", "tu"];

describe("computeWuxingFeatures", () => {
  it("classifies into one of the five canonical elements with a valid confidence", () => {
    const points = buildIdealFaceLandmarks();
    const result = computeWuxingFeatures(points);

    expect(VALID_SHAPES).toContain(result.faceShape);
    expect(result.shapeConfidence).toBeGreaterThan(0);
    expect(result.shapeConfidence).toBeLessThanOrEqual(1);
    expect(Number.isFinite(result.shapeConfidence)).toBe(true);
  });

  it("produces finite, well-formed geometric measurements", () => {
    const points = buildIdealFaceLandmarks();
    const result = computeWuxingFeatures(points);

    for (const m of result.measurements) {
      expect(Number.isFinite(m.value)).toBe(true);
      expect(m.theoryBasis).toBe("wuxing");
    }
    expect(result.measurements.map((m) => m.featureRef)).toEqual(
      expect.arrayContaining(["wuxing.width_height_ratio", "wuxing.jaw_forehead_ratio", "wuxing.jaw_angularity"]),
    );
  });

  it("is deterministic given identical landmark input", () => {
    const points = buildIdealFaceLandmarks();
    const a = computeWuxingFeatures(points);
    const b = computeWuxingFeatures(points);
    expect(a).toEqual(b);
  });

  it("throws on degenerate geometry rather than returning a fabricated shape", () => {
    const flat = Array.from({ length: 468 }, () => ({ x: 0.5, y: 0.5, z: 0 }));
    expect(() => computeWuxingFeatures(flat)).toThrow(RangeError);
  });
});
