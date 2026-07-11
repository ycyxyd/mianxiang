import { z } from "zod";

/**
 * Wire contract for the vision-service's MediaPipe Face Landmarker output.
 * Mirrored by the Python service's pydantic models in
 * apps/vision-service/app/models — kept in sync via the cross-language
 * contract test in packages/schema/src/landmarks.contract.test.ts.
 */
export const landmarkPointSchema = z.object({
  x: z.number().min(0).max(1),
  y: z.number().min(0).max(1),
  z: z.number(),
});
export type LandmarkPoint = z.infer<typeof landmarkPointSchema>;

export const MEDIAPIPE_FACE_LANDMARK_COUNT = 468;

export const faceLandmarksSchema = z.object({
  points: z.array(landmarkPointSchema).length(MEDIAPIPE_FACE_LANDMARK_COUNT),
  imageWidth: z.number().int().positive(),
  imageHeight: z.number().int().positive(),
  detectionConfidence: z.number().min(0).max(1),
  modelVersion: z.string().min(1),
});
export type FaceLandmarks = z.infer<typeof faceLandmarksSchema>;

export const landmarkExtractionResponseSchema = z.object({
  status: z.enum(["ok", "no_face_detected", "multiple_faces_detected", "low_quality"]),
  landmarks: faceLandmarksSchema.nullable(),
  message: z.string().optional(),
});
export type LandmarkExtractionResponse = z.infer<typeof landmarkExtractionResponseSchema>;
