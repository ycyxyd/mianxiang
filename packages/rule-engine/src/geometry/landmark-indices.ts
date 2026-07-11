/**
 * Named indices into MediaPipe Face Landmarker's canonical 468-point face
 * mesh (https://storage.googleapis.com/mediapipe-assets/documentation/mediapipe_face_landmark_fullsize.png).
 * "A"/"B" sides are used instead of anatomical left/right because MediaPipe's
 * mesh is defined in image space (mirrored relative to the subject) and the
 * physiognomy ratios below are symmetric in how they use each side, so the
 * mirroring never changes a computed ratio.
 */
export const LANDMARK = {
  // Vertical (三庭) reference points
  foreheadTop: 10, // approximates the hairline/trichion boundary used as the top of 上停
  glabella: 8, // 印堂, between the eyebrows — also the 命宫 anchor for 十二宫
  noseBase: 2, // subnasale, base of the nose — boundary between 中停 and 下停
  chinBottom: 152, // menton, bottom of the chin

  // Horizontal (五眼) reference points
  faceEdgeA: 234, // face contour, side A (near the ear)
  faceEdgeB: 454, // face contour, side B (near the ear)
  eyeOuterA: 33,
  eyeInnerA: 133,
  eyeInnerB: 362,
  eyeOuterB: 263,

  // Nose / 财帛宫 (wealth palace)
  noseTip: 1,
  noseWingA: 129,
  noseWingB: 358,
  noseBridge: 6, // 山根, bridge root — 疾厄宫 (health palace) anchor

  // Eyebrows / 兄弟宫 (siblings palace)
  browInnerA: 55,
  browInnerB: 285,
  browTailA: 105,
  browTailB: 334,

  // Eyelids / 田宅宫 (property palace)
  eyelidTopA: 159,
  eyelidTopB: 386,

  // Under-eye / 男女宫 (children palace)
  underEyeA: 145,
  underEyeB: 374,

  // Eye tail / 妻妾宫 (spouse palace) — 鱼尾, crow's-feet region
  eyeTailA: 33,
  eyeTailB: 263,

  // Temples / 迁移宫 (travel palace)
  templeA: 127,
  templeB: 356,

  // Forehead center / 官禄宫 (career palace)
  foreheadCenter: 9,

  // Upper forehead sides / 父母宫 (parents palace)
  foreheadUpperA: 68,
  foreheadUpperB: 298,

  // Eyebrow-tail upper forehead / 福德宫 (fortune/virtue palace)
  fudeA: 103,
  fudeB: 332,

  // Chin sides / 奴仆宫 (servants/subordinates palace)
  chinSideA: 172,
  chinSideB: 397,

  // Jaw width (五行 face-shape classification)
  jawA: 58,
  jawB: 288,
  cheekboneA: 116,
  cheekboneB: 345,
} as const;

export type LandmarkIndexName = keyof typeof LANDMARK;
