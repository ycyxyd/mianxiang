import { describe, expect, it } from "vitest";
import type { LandmarkPoint } from "@mianxiang/schema";
import { buildHandLandmarks, buildIdealFaceLandmarks } from "../test/fixtures.js";
import {
  computeCompatibilitySignals,
  computePalmFeatures,
  computeSantingRatios,
  computeWeightedOverallSignal,
  computeWuxingFeatures,
  computeWuyanRatios,
  RELATIONSHIP_MODE_WEIGHTS,
} from "./index.js";

/**
 * Randomized invariant ("fuzz") suite: the rule engine must uphold its
 * mathematical contracts for ANY plausible geometry, not just the calibrated
 * fixtures. A seeded LCG keeps failures reproducible — when a case fails,
 * the seed number in the failure message pinpoints it.
 */

function lcg(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 0xffffffff;
  };
}

function perturbFace(rand: () => number, magnitude: number): LandmarkPoint[] {
  return buildIdealFaceLandmarks().map((p) => ({
    x: Math.min(1, Math.max(0, p.x + (rand() - 0.5) * magnitude)),
    y: Math.min(1, Math.max(0, p.y + (rand() - 0.5) * magnitude)),
    z: p.z,
  }));
}

function randomHand(rand: () => number): LandmarkPoint[] {
  return buildHandLandmarks({
    aspectRatio: 0.9 + rand() * 0.7, // 0.9–1.6
    fingerPalmRatio: 0.6 + rand() * 0.35, // 0.6–0.95
    digitRatio2d4d: 0.85 + rand() * 0.25,
    pinkyRingRatio: 0.65 + rand() * 0.3,
    thumbPalmRatio: 0.55 + rand() * 0.3,
  });
}

const RUNS = 200;

describe("fuzz: face geometry invariants", () => {
  it("santing ratios always sum to 1 and stay finite under perturbation", () => {
    for (let seed = 1; seed <= RUNS; seed++) {
      const rand = lcg(seed);
      const points = perturbFace(rand, 0.04);
      const features = computeSantingRatios(points);
      // The three *_ratio features partition the face height; balance_score
      // is a separate derived score and does not participate in the sum.
      const ratios = features.filter((f) => f.featureRef.endsWith("_ratio"));
      expect(ratios).toHaveLength(3);
      const sum = ratios.reduce((a, f) => a + f.value, 0);
      expect(Number.isFinite(sum), `seed ${seed}: non-finite santing sum`).toBe(true);
      expect(sum, `seed ${seed}`).toBeCloseTo(1, 6);
      for (const f of features) expect(f.value, `seed ${seed}: ${f.featureRef}`).toBeGreaterThanOrEqual(0);
    }
  });

  it("wuyan ratios are finite and non-negative under perturbation", () => {
    for (let seed = 1; seed <= RUNS; seed++) {
      const rand = lcg(seed + 10_000);
      for (const f of computeWuyanRatios(perturbFace(rand, 0.04))) {
        expect(Number.isFinite(f.value), `seed ${seed}: ${f.featureRef}`).toBe(true);
        expect(f.value, `seed ${seed}: ${f.featureRef}`).toBeGreaterThanOrEqual(0);
      }
    }
  });

  it("wuxing confidence is a valid probability with finite measurements", () => {
    for (let seed = 1; seed <= RUNS; seed++) {
      const rand = lcg(seed + 20_000);
      const features = computeWuxingFeatures(perturbFace(rand, 0.04));
      expect(features.shapeConfidence, `seed ${seed}`).toBeGreaterThan(0);
      expect(features.shapeConfidence, `seed ${seed}`).toBeLessThanOrEqual(1);
      // Best-of-5 softmax can never dip below the uniform floor.
      expect(features.shapeConfidence, `seed ${seed}`).toBeGreaterThanOrEqual(1 / 5 - 1e-9);
      for (const m of features.measurements) {
        expect(Number.isFinite(m.value), `seed ${seed}: ${m.featureRef}`).toBe(true);
      }
    }
  });
});

describe("fuzz: palm geometry invariants", () => {
  it("palm features are finite, positive, with valid shape confidence", () => {
    for (let seed = 1; seed <= RUNS; seed++) {
      const rand = lcg(seed + 30_000);
      const features = computePalmFeatures(randomHand(rand), rand() > 0.5 ? "left" : "right");
      expect(features.shapeConfidence, `seed ${seed}`).toBeGreaterThanOrEqual(1 / 5 - 1e-9);
      expect(features.shapeConfidence, `seed ${seed}`).toBeLessThanOrEqual(1);
      for (const m of features.measurements) {
        expect(Number.isFinite(m.value), `seed ${seed}: ${m.featureRef}`).toBe(true);
        expect(m.value, `seed ${seed}: ${m.featureRef}`).toBeGreaterThan(0);
      }
    }
  });
});

describe("fuzz: compatibility invariants", () => {
  const SHAPES = ["jin", "mu", "shui", "huo", "tu"] as const;
  const MODES = Object.keys(RELATIONSHIP_MODE_WEIGHTS) as Array<keyof typeof RELATIONSHIP_MODE_WEIGHTS>;

  it("every shape pair × mode yields a weighted overall inside [0,1]", () => {
    for (let seed = 1; seed <= RUNS; seed++) {
      const rand = lcg(seed + 40_000);
      const faceA = computeWuxingFeatures(perturbFace(rand, 0.04));
      const faceB = computeWuxingFeatures(perturbFace(rand, 0.04));
      const santingA = computeSantingRatios(perturbFace(rand, 0.04));
      const santingB = computeSantingRatios(perturbFace(rand, 0.04));
      const featuresA = [...santingA, ...faceA.measurements];
      const featuresB = [...santingB, ...faceB.measurements];

      const withHands = rand() > 0.5;
      const signals = computeCompatibilitySignals(
        SHAPES[Math.floor(rand() * 5)]!,
        SHAPES[Math.floor(rand() * 5)]!,
        featuresA,
        featuresB,
        withHands
          ? { handShapeA: SHAPES[Math.floor(rand() * 5)]!, handShapeB: SHAPES[Math.floor(rand() * 5)]! }
          : undefined,
      );
      expect(signals.length).toBe(withHands ? 4 : 3);

      for (const mode of MODES) {
        const { overallScore, appliedWeights } = computeWeightedOverallSignal(mode, signals);
        expect(overallScore, `seed ${seed} mode ${mode}`).toBeGreaterThanOrEqual(0);
        expect(overallScore, `seed ${seed} mode ${mode}`).toBeLessThanOrEqual(1);
        const weightSum = Object.values(appliedWeights).reduce((a, b) => a + b, 0);
        expect(weightSum, `seed ${seed} mode ${mode}`).toBeCloseTo(1, 9);
      }
    }
  });

  it("degenerate (collapsed) geometry throws RangeError, never returns NaN", () => {
    const collapsedFace = Array.from({ length: 468 }, () => ({ x: 0.5, y: 0.5, z: 0 }));
    const collapsedHand = Array.from({ length: 21 }, () => ({ x: 0.5, y: 0.5, z: 0 }));
    expect(() => computeWuxingFeatures(collapsedFace)).toThrow(RangeError);
    expect(() => computePalmFeatures(collapsedHand, "right")).toThrow(RangeError);
  });
});
