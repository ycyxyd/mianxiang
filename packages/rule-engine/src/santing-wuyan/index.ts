import type { LandmarkPoint, MeasuredFeature } from "@mianxiang/schema";
import { LANDMARK } from "../geometry/landmark-indices.js";
import { getPoint, horizontalDistance, verticalDistance } from "../geometry/math.js";

/**
 * 三庭 (Three Courts): the face's vertical thirds — forehead-to-brow (上停,
 * governs youth), brow-to-nose-base (中停, governs middle age), and
 * nose-base-to-chin (下停, governs later years). Classical proportion theory
 * holds the ideal face divides these into equal thirds.
 */
export function computeSantingRatios(points: readonly LandmarkPoint[]): MeasuredFeature[] {
  const foreheadTop = getPoint(points, LANDMARK.foreheadTop);
  const glabella = getPoint(points, LANDMARK.glabella);
  const noseBase = getPoint(points, LANDMARK.noseBase);
  const chinBottom = getPoint(points, LANDMARK.chinBottom);

  const upper = verticalDistance(foreheadTop, glabella);
  const middle = verticalDistance(glabella, noseBase);
  const lower = verticalDistance(noseBase, chinBottom);
  const total = upper + middle + lower;

  if (total <= 0) {
    throw new RangeError("Degenerate face height while computing santing ratios");
  }

  return [
    {
      featureRef: "santing.upper_ratio",
      label: "上停占比（少年运）",
      value: upper / total,
      unit: "ratio",
      theoryBasis: "santing_wuyan",
    },
    {
      featureRef: "santing.middle_ratio",
      label: "中停占比（中年运）",
      value: middle / total,
      unit: "ratio",
      theoryBasis: "santing_wuyan",
    },
    {
      featureRef: "santing.lower_ratio",
      label: "下停占比（晚年运）",
      value: lower / total,
      unit: "ratio",
      theoryBasis: "santing_wuyan",
    },
    {
      featureRef: "santing.balance_score",
      label: "三庭均衡度",
      value: 1 - (Math.max(upper, middle, lower) - Math.min(upper, middle, lower)) / total,
      unit: "score",
      theoryBasis: "santing_wuyan",
    },
  ];
}

/**
 * 五眼 (Five Eyes): the face's horizontal fifths, each ideally equal to one
 * eye-width — outer-face-edge to eye-outer-corner (x2), eye-width (x2), and
 * inter-eye distance.
 */
export function computeWuyanRatios(points: readonly LandmarkPoint[]): MeasuredFeature[] {
  const faceEdgeA = getPoint(points, LANDMARK.faceEdgeA);
  const eyeOuterA = getPoint(points, LANDMARK.eyeOuterA);
  const eyeInnerA = getPoint(points, LANDMARK.eyeInnerA);
  const eyeInnerB = getPoint(points, LANDMARK.eyeInnerB);
  const eyeOuterB = getPoint(points, LANDMARK.eyeOuterB);
  const faceEdgeB = getPoint(points, LANDMARK.faceEdgeB);

  const segmentA = horizontalDistance(faceEdgeA, eyeOuterA);
  const eyeWidthA = horizontalDistance(eyeOuterA, eyeInnerA);
  const interEye = horizontalDistance(eyeInnerA, eyeInnerB);
  const eyeWidthB = horizontalDistance(eyeInnerB, eyeOuterB);
  const segmentB = horizontalDistance(eyeOuterB, faceEdgeB);

  const total = segmentA + eyeWidthA + interEye + eyeWidthB + segmentB;
  if (total <= 0) {
    throw new RangeError("Degenerate face width while computing wuyan ratios");
  }

  const idealSegment = 1 / 5;
  const segments = [segmentA, eyeWidthA, interEye, eyeWidthB, segmentB].map((s) => s / total);
  const deviation = segments.reduce((acc, s) => acc + Math.abs(s - idealSegment), 0) / 5;

  return [
    { featureRef: "wuyan.segment_a_ratio", label: "外眼角至面部边缘（A侧）", value: segmentA / total, unit: "ratio", theoryBasis: "santing_wuyan" },
    { featureRef: "wuyan.eye_width_a_ratio", label: "眼宽（A侧）", value: eyeWidthA / total, unit: "ratio", theoryBasis: "santing_wuyan" },
    { featureRef: "wuyan.inter_eye_ratio", label: "眼间距", value: interEye / total, unit: "ratio", theoryBasis: "santing_wuyan" },
    { featureRef: "wuyan.eye_width_b_ratio", label: "眼宽（B侧）", value: eyeWidthB / total, unit: "ratio", theoryBasis: "santing_wuyan" },
    { featureRef: "wuyan.segment_b_ratio", label: "外眼角至面部边缘（B侧）", value: segmentB / total, unit: "ratio", theoryBasis: "santing_wuyan" },
    { featureRef: "wuyan.balance_score", label: "五眼均衡度", value: 1 - deviation, unit: "score", theoryBasis: "santing_wuyan" },
  ];
}
