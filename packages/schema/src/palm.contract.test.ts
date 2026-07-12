import { describe, expect, it } from "vitest";
import { MEDIAPIPE_HAND_LANDMARK_COUNT, palmLandmarkExtractionResponseSchema } from "./palm.js";

/**
 * Cross-language wire-contract lock: this payload is byte-shaped like what
 * apps/vision-service's pydantic models emit (camelCase aliases,
 * model_dump(by_alias=True)) — mirrored by tests/test_palm_schemas.py on the
 * Python side. If either side drifts, one of the two suites goes red.
 */
const WIRE_PAYLOAD = {
  status: "ok",
  landmarks: {
    points: Array.from({ length: MEDIAPIPE_HAND_LANDMARK_COUNT }, () => ({ x: 0.5, y: 0.5, z: 0.0 })),
    handedness: "left",
    imageWidth: 640,
    imageHeight: 480,
    detectionConfidence: 0.953,
    modelVersion: "hand_landmarker_v1",
  },
  lines: [
    { line: "life", detected: true, lengthRatio: 0.82, clarityScore: 0.7 },
    { line: "head", detected: true, lengthRatio: 0.65, clarityScore: 0.55 },
    { line: "heart", detected: true, lengthRatio: 0.71, clarityScore: 0.62 },
    { line: "fate", detected: false, lengthRatio: 0.0, clarityScore: 0.0 },
  ],
};

describe("palm wire contract (vision-service ↔ core-api)", () => {
  it("parses the exact camelCase shape the Python service emits", () => {
    const parsed = palmLandmarkExtractionResponseSchema.parse(WIRE_PAYLOAD);
    expect(parsed.landmarks?.points).toHaveLength(21);
    expect(parsed.landmarks?.handedness).toBe("left");
    expect(parsed.lines?.filter((l) => l.detected)).toHaveLength(3);
  });

  it("rejects a 20-point hand (topology drift must fail loudly)", () => {
    const bad = {
      ...WIRE_PAYLOAD,
      landmarks: { ...WIRE_PAYLOAD.landmarks, points: WIRE_PAYLOAD.landmarks.points.slice(0, 20) },
    };
    expect(() => palmLandmarkExtractionResponseSchema.parse(bad)).toThrow();
  });

  it("accepts failure statuses with null landmarks/lines", () => {
    const parsed = palmLandmarkExtractionResponseSchema.parse({
      status: "no_hand_detected",
      landmarks: null,
      lines: null,
    });
    expect(parsed.status).toBe("no_hand_detected");
    expect(parsed.landmarks).toBeNull();
  });
});
