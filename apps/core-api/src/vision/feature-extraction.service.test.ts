import { describe, expect, it } from "vitest";
import type { FaceLandmarks } from "@mianxiang/schema";
import { LANDMARK } from "@mianxiang/rule-engine";
import { FeatureExtractionService } from "./feature-extraction.service.js";

/** Same ideal-face geometry as packages/rule-engine's fixture, but shaped as
 *  a vision-service wire response (FaceLandmarks) — exercises the exact
 *  boundary this service owns. */
function idealFaceLandmarks(): FaceLandmarks {
  const points = Array.from({ length: 468 }, () => ({ x: 0.5, y: 0.5, z: 0 }));
  const set = (index: number, x: number, y: number) => {
    points[index] = { x, y, z: 0 };
  };

  set(LANDMARK.foreheadTop, 0.5, 0.1);
  set(LANDMARK.glabella, 0.5, 0.1 + 0.8 / 3);
  set(LANDMARK.noseBase, 0.5, 0.1 + (2 * 0.8) / 3);
  set(LANDMARK.chinBottom, 0.5, 0.9);
  set(LANDMARK.faceEdgeA, 0.2, 0.45);
  set(LANDMARK.eyeOuterA, 0.32, 0.45);
  set(LANDMARK.eyeInnerA, 0.44, 0.45);
  set(LANDMARK.eyeInnerB, 0.56, 0.45);
  set(LANDMARK.eyeOuterB, 0.68, 0.45);
  set(LANDMARK.faceEdgeB, 0.8, 0.45);
  set(LANDMARK.browInnerA, 0.44, 0.35);
  set(LANDMARK.browInnerB, 0.56, 0.35);
  set(LANDMARK.browTailA, 0.3, 0.33);
  set(LANDMARK.browTailB, 0.7, 0.33);
  set(LANDMARK.eyelidTopA, 0.38, 0.42);
  set(LANDMARK.eyelidTopB, 0.62, 0.42);
  set(LANDMARK.underEyeA, 0.38, 0.48);
  set(LANDMARK.underEyeB, 0.62, 0.48);
  set(LANDMARK.noseWingA, 0.46, 0.6);
  set(LANDMARK.noseWingB, 0.54, 0.6);
  set(LANDMARK.noseBridge, 0.5, 0.5);
  set(LANDMARK.templeA, 0.22, 0.25);
  set(LANDMARK.templeB, 0.78, 0.25);
  set(LANDMARK.foreheadCenter, 0.5, 0.2);
  set(LANDMARK.fudeA, 0.28, 0.28);
  set(LANDMARK.fudeB, 0.72, 0.28);
  set(LANDMARK.foreheadUpperA, 0.3, 0.18);
  set(LANDMARK.foreheadUpperB, 0.7, 0.18);
  set(LANDMARK.chinSideA, 0.35, 0.82);
  set(LANDMARK.chinSideB, 0.65, 0.82);
  set(LANDMARK.jawA, 0.3, 0.8);
  set(LANDMARK.jawB, 0.7, 0.8);
  set(LANDMARK.cheekboneA, 0.25, 0.55);
  set(LANDMARK.cheekboneB, 0.75, 0.55);

  return {
    points,
    imageWidth: 1080,
    imageHeight: 1080,
    detectionConfidence: 0.9,
    modelVersion: "face_landmarker_v2",
  };
}

describe("FeatureExtractionService", () => {
  const service = new FeatureExtractionService();

  it("produces a schema-valid FeatureSnapshot from wire-format landmarks", () => {
    const snapshot = service.extract(idealFaceLandmarks());

    expect(snapshot.santingWuyan.length).toBeGreaterThanOrEqual(10); // 4 santing + 6 wuyan
    expect(snapshot.shierGong).toHaveLength(12);
    expect(["jin", "mu", "shui", "huo", "tu"]).toContain(snapshot.wuxing.faceShape);
    expect(snapshot.visionServiceVersion).toBe("face_landmarker_v2");
  });

  it("carries the balanced santing ratios through to the snapshot", () => {
    const snapshot = service.extract(idealFaceLandmarks());
    const upper = snapshot.santingWuyan.find((f) => f.featureRef === "santing.upper_ratio");
    expect(upper?.value).toBeCloseTo(1 / 3, 2);
  });

  it("throws (rather than emitting a partial snapshot) on degenerate landmarks", () => {
    const degenerate = idealFaceLandmarks();
    degenerate.points = degenerate.points.map(() => ({ x: 0.5, y: 0.5, z: 0 }));
    expect(() => service.extract(degenerate)).toThrow();
  });
});
