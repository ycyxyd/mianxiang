import { describe, expect, it } from "vitest";
import {
  MEDIAPIPE_FACE_LANDMARK_COUNT,
  faceLandmarksSchema,
  featureRefSchema,
  featureSnapshotSchema,
  readingOutputSchema,
  compatibilityOutputSchema,
  harnessContextSchema,
  CURRENT_POLICY_VERSION,
  policyVersionSchema,
} from "./index.js";

describe("faceLandmarksSchema", () => {
  it("accepts exactly 468 points and rejects any other count", () => {
    const points = Array.from({ length: MEDIAPIPE_FACE_LANDMARK_COUNT }, () => ({ x: 0.5, y: 0.5, z: 0 }));
    const result = faceLandmarksSchema.safeParse({
      points,
      imageWidth: 1080,
      imageHeight: 1080,
      detectionConfidence: 0.95,
      modelVersion: "face_landmarker_v2",
    });
    expect(result.success).toBe(true);

    const short = faceLandmarksSchema.safeParse({
      points: points.slice(0, 10),
      imageWidth: 1080,
      imageHeight: 1080,
      detectionConfidence: 0.95,
      modelVersion: "face_landmarker_v2",
    });
    expect(short.success).toBe(false);
  });
});

describe("featureRefSchema", () => {
  it("accepts dotted domain.metric identifiers", () => {
    expect(featureRefSchema.safeParse("santing.upper_ratio").success).toBe(true);
    expect(featureRefSchema.safeParse("shiergong.ming.openness").success).toBe(true);
  });

  it("rejects refs without a domain separator", () => {
    expect(featureRefSchema.safeParse("upperratio").success).toBe(false);
    expect(featureRefSchema.safeParse("Santing.Upper").success).toBe(false);
  });
});

describe("readingOutputSchema", () => {
  it("requires at least 3 traits, each citing a source feature", () => {
    const tooFew = readingOutputSchema.safeParse({
      summary: "s",
      traits: [{ title: "t", narrative: "n", tone: "strength", sourceFeatureRefs: ["santing.upper_ratio"], theoryBasis: "santing_wuyan" }],
      disclaimer: "d",
    });
    expect(tooFew.success).toBe(false);
  });

  it("rejects a trait with zero source citations (no fabricated claims)", () => {
    const noCitation = readingOutputSchema.safeParse({
      summary: "s",
      traits: Array.from({ length: 3 }, () => ({
        title: "t",
        narrative: "n",
        tone: "strength",
        sourceFeatureRefs: [],
        theoryBasis: "santing_wuyan",
      })),
      disclaimer: "d",
    });
    expect(noCitation.success).toBe(false);
  });
});

describe("compatibilityOutputSchema", () => {
  it("always requires a constructiveClosing field, even conceptually for low scores", () => {
    const missingClosing = compatibilityOutputSchema.safeParse({
      relationshipMode: "friendship",
      overallNarrative: "o",
      dimensions: [{ dimension: "wuxing_cycle", signalScore: 0.2, narrative: "n", sourceFeatureRefs: ["wuxing.face_shape"] }],
      disclaimer: "d",
    });
    expect(missingClosing.success).toBe(false);
  });
});

describe("harnessContextSchema", () => {
  it("never includes a raw-photo field by construction", () => {
    const shape = harnessContextSchema.shape;
    expect(Object.keys(shape)).not.toContain("photo");
    expect(Object.keys(shape)).not.toContain("image");
  });
});

describe("CURRENT_POLICY_VERSION", () => {
  it("is itself a valid policyVersionSchema", () => {
    expect(policyVersionSchema.safeParse(CURRENT_POLICY_VERSION).success).toBe(true);
  });
});

describe("featureSnapshotSchema", () => {
  it("round-trips a minimal valid snapshot", () => {
    const snapshot = {
      snapshotId: "550e8400-e29b-41d4-a716-446655440000",
      santingWuyan: [{ featureRef: "santing.upper_ratio", label: "l", value: 0.33, unit: "ratio", theoryBasis: "santing_wuyan" }],
      shierGong: [{ featureRef: "shiergong.ming.openness", label: "l", value: 0.2, unit: "ratio", theoryBasis: "shier_gong", palace: "ming" }],
      wuxing: {
        faceShape: "mu",
        shapeConfidence: 0.8,
        measurements: [{ featureRef: "wuxing.width_height_ratio", label: "l", value: 0.75, unit: "ratio", theoryBasis: "wuxing" }],
      },
      computedAt: new Date().toISOString(),
      visionServiceVersion: "0.1.0",
      ruleEngineVersion: "0.1.0",
    };
    const result = featureSnapshotSchema.safeParse(snapshot);
    expect(result.success).toBe(true);
  });
});
