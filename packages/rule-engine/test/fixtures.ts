import type { LandmarkPoint } from "@mianxiang/schema";
import { LANDMARK } from "../src/geometry/landmark-indices.js";
import { HAND_LANDMARK } from "../src/geometry/hand-landmark-indices.js";

/**
 * Builds a synthetic 468-point face mesh with a deliberately "textbook ideal"
 * three-court / five-eye geometry (each of the three vertical courts and each
 * of the five horizontal eye-segments is exactly 1/3 and 1/5 of the total
 * respectively), so the rule-engine's ratio math can be asserted against
 * exact expected values instead of only smoke-tested.
 */
export function buildIdealFaceLandmarks(): LandmarkPoint[] {
  const points: LandmarkPoint[] = Array.from({ length: 468 }, () => ({ x: 0, y: 0, z: 0 }));
  const set = (index: number, x: number, y: number, z = 0) => {
    points[index] = { x, y, z };
  };

  // Vertical thirds: foreheadTop(0.1) -> glabella(0.3667) -> noseBase(0.6333) -> chinBottom(0.9)
  set(LANDMARK.foreheadTop, 0.5, 0.1);
  set(LANDMARK.glabella, 0.5, 0.1 + 0.8 / 3);
  set(LANDMARK.noseBase, 0.5, 0.1 + (2 * 0.8) / 3);
  set(LANDMARK.chinBottom, 0.5, 0.9);

  // Horizontal fifths: faceEdgeA(0.2) .. faceEdgeB(0.8), each segment 0.12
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

  return points;
}

/**
 * Builds a synthetic 21-point hand with exact target proportions so palm
 * geometry can be asserted against closed-form expected values. All finger
 * segments are laid out as straight vertical polylines, so each finger's
 * polyline length equals the plain MCP→TIP distance.
 */
export function buildHandLandmarks(params: {
  /** palmLength / palmWidth */
  aspectRatio: number;
  /** middle-finger length / palmLength */
  fingerPalmRatio: number;
  /** index length / ring length (default 0.95) */
  digitRatio2d4d?: number;
  /** pinky length / ring length (default 0.8) */
  pinkyRingRatio?: number;
  /** thumb length / palm length (default 0.68) */
  thumbPalmRatio?: number;
}): LandmarkPoint[] {
  const digitRatio = params.digitRatio2d4d ?? 0.95;
  const pinkyRing = params.pinkyRingRatio ?? 0.8;
  const thumbPalm = params.thumbPalmRatio ?? 0.68;

  const palmWidth = 0.3;
  const palmLength = params.aspectRatio * palmWidth;
  const wristY = 0.9;
  const mcpY = wristY - palmLength;

  const middleLen = params.fingerPalmRatio * palmLength;
  const ringLen = middleLen * 0.93;
  const indexLen = ringLen * digitRatio;
  const pinkyLen = ringLen * pinkyRing;
  const thumbLen = thumbPalm * palmLength;

  const points: LandmarkPoint[] = Array.from({ length: 21 }, () => ({ x: 0, y: 0, z: 0 }));
  const set = (index: number, x: number, y: number) => {
    points[index] = { x, y, z: 0 };
  };

  const H = HAND_LANDMARK;
  set(H.wrist, 0.5, wristY);

  const finger = (mcp: number, pip: number, dip: number, tip: number, x: number, length: number) => {
    set(mcp, x, mcpY);
    set(pip, x, mcpY - length / 3);
    set(dip, x, mcpY - (2 * length) / 3);
    set(tip, x, mcpY - length);
  };

  finger(H.indexMcp, H.indexPip, H.indexDip, H.indexTip, 0.35, indexLen);
  finger(H.middleMcp, H.middlePip, H.middleDip, H.middleTip, 0.5, middleLen);
  finger(H.ringMcp, H.ringPip, H.ringDip, H.ringTip, 0.575, ringLen);
  finger(H.pinkyMcp, H.pinkyPip, H.pinkyDip, H.pinkyTip, 0.65, pinkyLen);

  // Thumb: straight vertical polyline on the radial side.
  const thumbX = 0.28;
  const thumbBaseY = wristY - 0.05;
  set(H.thumbCmc, thumbX, thumbBaseY);
  set(H.thumbMcp, thumbX, thumbBaseY - thumbLen / 3);
  set(H.thumbIp, thumbX, thumbBaseY - (2 * thumbLen) / 3);
  set(H.thumbTip, thumbX, thumbBaseY - thumbLen);

  return points;
}
