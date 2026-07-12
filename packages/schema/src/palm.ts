import { z } from "zod";
import { measuredFeatureSchema } from "./features.js";
import { landmarkPointSchema } from "./landmarks.js";

/**
 * Wire contracts for the palm-reading pipeline. Theory basis and the
 * geometry→featureRef mapping are documented in
 * docs/knowledge-base/palmistry.md — every ref emitted here must be listed
 * there, since the Convergence citation-validator only accepts refs that the
 * rule engine actually measured.
 */

/** MediaPipe Hand Landmarker emits exactly 21 hand-knuckle keypoints. */
export const MEDIAPIPE_HAND_LANDMARK_COUNT = 21;

export const handednessSchema = z.enum(["left", "right"]);
export type Handedness = z.infer<typeof handednessSchema>;

export const handLandmarksSchema = z.object({
  points: z.array(landmarkPointSchema).length(MEDIAPIPE_HAND_LANDMARK_COUNT),
  handedness: handednessSchema,
  imageWidth: z.number().int().positive(),
  imageHeight: z.number().int().positive(),
  detectionConfidence: z.number().min(0).max(1),
  modelVersion: z.string().min(1),
});
export type HandLandmarks = z.infer<typeof handLandmarksSchema>;

/** The four principal palm lines extracted by the vision service's classical
 *  CV stage (palm-ROI line extraction), NOT derivable from the 21 keypoints. */
export const palmLineKindSchema = z.enum(["life", "head", "heart", "fate"]);
export type PalmLineKind = z.infer<typeof palmLineKindSchema>;

export const palmLineMeasurementSchema = z.object({
  line: palmLineKindSchema,
  detected: z.boolean(),
  /** Line arc length normalized by palm length; 0 when not detected. */
  lengthRatio: z.number().min(0).max(2),
  /** Contrast/continuity confidence of the extraction; 0 when not detected. */
  clarityScore: z.number().min(0).max(1),
});
export type PalmLineMeasurement = z.infer<typeof palmLineMeasurementSchema>;

export const palmLandmarkExtractionResponseSchema = z.object({
  status: z.enum(["ok", "no_hand_detected", "multiple_hands_detected", "low_quality"]),
  landmarks: handLandmarksSchema.nullable(),
  lines: z.array(palmLineMeasurementSchema).nullable(),
  message: z.string().optional(),
});
export type PalmLandmarkExtractionResponse = z.infer<typeof palmLandmarkExtractionResponseSchema>;

/** 五行手型 — same element cycle as the wuxing face shapes, enabling
 *  face+palm 合参 and hand-vs-hand compatibility on one cycle. */
export const wuxingHandShapeSchema = z.enum(["jin", "mu", "shui", "huo", "tu"]);
export type WuxingHandShape = z.infer<typeof wuxingHandShapeSchema>;

export const palmFeaturesSchema = z.object({
  handShape: wuxingHandShapeSchema,
  shapeConfidence: z.number().min(0).max(1),
  handedness: handednessSchema,
  measurements: z.array(measuredFeatureSchema).min(1),
});
export type PalmFeatures = z.infer<typeof palmFeaturesSchema>;

/** Persisted per-palm-capture snapshot, mirroring FeatureSnapshot for faces. */
export const palmFeatureSnapshotSchema = z.object({
  snapshotId: z.string().uuid(),
  palm: palmFeaturesSchema,
  computedAt: z.string().datetime(),
  visionServiceVersion: z.string().min(1),
  ruleEngineVersion: z.string().min(1),
});
export type PalmFeatureSnapshot = z.infer<typeof palmFeatureSnapshotSchema>;
