import { describe, expect, it } from "vitest";
import { buildIdealFaceLandmarks } from "../../test/fixtures.js";
import { computeShierGongFeatures } from "./index.js";

const EXPECTED_PALACES = [
  "ming",
  "caibo",
  "xiongdi",
  "tianzhai",
  "nanu",
  "nuipu",
  "qie",
  "jie",
  "qianyi",
  "guanlu",
  "fude",
  "fumu",
];

describe("computeShierGongFeatures", () => {
  it("returns exactly the twelve classical palaces", () => {
    const points = buildIdealFaceLandmarks();
    const features = computeShierGongFeatures(points);
    expect(features.map((f) => f.palace).sort()).toEqual([...EXPECTED_PALACES].sort());
  });

  it("gives a symmetric fixture near-perfect symmetry scores", () => {
    const points = buildIdealFaceLandmarks();
    const features = computeShierGongFeatures(points);
    const byPalace = Object.fromEntries(features.map((f) => [f.palace, f.value]));

    expect(byPalace["xiongdi"]).toBeGreaterThan(0.98); // eyebrow symmetry
    expect(byPalace["qie"]).toBeGreaterThan(0.98); // eye-tail symmetry
  });

  it("produces finite values for every palace", () => {
    const points = buildIdealFaceLandmarks();
    const features = computeShierGongFeatures(points);
    for (const f of features) {
      expect(Number.isFinite(f.value)).toBe(true);
      expect(f.theoryBasis).toBe("shier_gong");
    }
  });
});
