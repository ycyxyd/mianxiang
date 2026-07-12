/**
 * MediaPipe Hand Landmarker's canonical 21-point topology (indices 0–20).
 * https://ai.google.dev/edge/mediapipe/solutions/vision/hand_landmarker
 * The vision service validates the count against
 * @mianxiang/schema's MEDIAPIPE_HAND_LANDMARK_COUNT before anything here runs.
 */
export const HAND_LANDMARK = {
  wrist: 0,
  thumbCmc: 1,
  thumbMcp: 2,
  thumbIp: 3,
  thumbTip: 4,
  indexMcp: 5,
  indexPip: 6,
  indexDip: 7,
  indexTip: 8,
  middleMcp: 9,
  middlePip: 10,
  middleDip: 11,
  middleTip: 12,
  ringMcp: 13,
  ringPip: 14,
  ringDip: 15,
  ringTip: 16,
  pinkyMcp: 17,
  pinkyPip: 18,
  pinkyDip: 19,
  pinkyTip: 20,
} as const;
