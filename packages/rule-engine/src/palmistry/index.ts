import type {
  Handedness,
  LandmarkPoint,
  MeasuredFeature,
  PalmFeatures,
  PalmLineMeasurement,
  WuxingHandShape,
} from "@mianxiang/schema";
import { HAND_LANDMARK } from "../geometry/hand-landmark-indices.js";
import { euclideanDistance, getPoint } from "../geometry/math.js";

/**
 * 手相 (palmistry) geometry over MediaPipe's 21 hand keypoints.
 * Theory basis, prototype calibration, and the deliberate limits of what a
 * single photo can measure are documented in docs/knowledge-base/palmistry.md
 * (五行手型 §4, 五指 §5). Principal palm LINES are not derivable from the 21
 * keypoints — they arrive from the vision service's CV stage and are
 * normalized by buildPalmLineFeatures below.
 */

interface HandShapePrototype {
  shape: WuxingHandShape;
  /** palmLength / palmWidth — square hands ≈1.0, elongated ≥1.3 */
  aspectRatio: number;
  /** middle-finger length / palmLength — short ≈0.68, long ≥0.85 */
  fingerPalmRatio: number;
}

/** Calibrated against typical hand proportions; see knowledge base §4 for
 *  the mapping to the classical 金木水火土 hand-type descriptions. */
const HAND_PROTOTYPES: HandShapePrototype[] = [
  { shape: "mu", aspectRatio: 1.4, fingerPalmRatio: 0.88 }, // 木形手：掌长指长
  { shape: "huo", aspectRatio: 1.35, fingerPalmRatio: 0.72 }, // 火形手：掌长指短
  { shape: "tu", aspectRatio: 1.02, fingerPalmRatio: 0.68 }, // 土形手：掌方指短
  { shape: "jin", aspectRatio: 1.08, fingerPalmRatio: 0.8 }, // 金形手：掌方指匀
  { shape: "shui", aspectRatio: 1.22, fingerPalmRatio: 0.85 }, // 水形手：掌圆指丰
];

const SOFTMAX_TEMPERATURE = 0.15;

function polylineLength(points: readonly LandmarkPoint[], indices: readonly number[]): number {
  let total = 0;
  for (let i = 1; i < indices.length; i++) {
    total += euclideanDistance(getPoint(points, indices[i - 1]!), getPoint(points, indices[i]!));
  }
  return total;
}

export function computePalmFeatures(points: readonly LandmarkPoint[], handedness: Handedness): PalmFeatures {
  const L = HAND_LANDMARK;
  const palmLength = euclideanDistance(getPoint(points, L.wrist), getPoint(points, L.middleMcp));
  const palmWidth = euclideanDistance(getPoint(points, L.indexMcp), getPoint(points, L.pinkyMcp));

  if (palmLength <= 0 || palmWidth <= 0) {
    throw new RangeError("Degenerate hand geometry while computing palm features");
  }

  const thumbLength = polylineLength(points, [L.thumbCmc, L.thumbMcp, L.thumbIp, L.thumbTip]);
  const indexLength = polylineLength(points, [L.indexMcp, L.indexPip, L.indexDip, L.indexTip]);
  const middleLength = polylineLength(points, [L.middleMcp, L.middlePip, L.middleDip, L.middleTip]);
  const ringLength = polylineLength(points, [L.ringMcp, L.ringPip, L.ringDip, L.ringTip]);
  const pinkyLength = polylineLength(points, [L.pinkyMcp, L.pinkyPip, L.pinkyDip, L.pinkyTip]);

  if (ringLength <= 0 || middleLength <= 0) {
    throw new RangeError("Degenerate finger geometry while computing palm features");
  }

  const aspectRatio = palmLength / palmWidth;
  const fingerPalmRatio = middleLength / palmLength;
  const digitRatio2d4d = indexLength / ringLength;
  const thumbPalmRatio = thumbLength / palmLength;
  const pinkyRingRatio = pinkyLength / ringLength;

  const distances = HAND_PROTOTYPES.map((p) => ({
    shape: p.shape,
    distance: Math.hypot(aspectRatio - p.aspectRatio, fingerPalmRatio - p.fingerPalmRatio),
  }));
  const weights = distances.map((d) => Math.exp(-d.distance / SOFTMAX_TEMPERATURE));
  const weightSum = weights.reduce((a, b) => a + b, 0);

  let bestIndex = 0;
  for (let i = 1; i < distances.length; i++) {
    if ((distances[i]?.distance ?? Infinity) < (distances[bestIndex]?.distance ?? Infinity)) bestIndex = i;
  }

  const measurements: MeasuredFeature[] = [
    { featureRef: "palm.aspect_ratio", label: "掌长宽比", value: aspectRatio, unit: "ratio", theoryBasis: "wuxing_hand" },
    { featureRef: "palm.finger_palm_ratio", label: "指掌比(中指)", value: fingerPalmRatio, unit: "ratio", theoryBasis: "wuxing_hand" },
    { featureRef: "palm.digit_ratio_2d4d", label: "食指/无名指比", value: digitRatio2d4d, unit: "ratio", theoryBasis: "five_fingers" },
    { featureRef: "palm.thumb_palm_ratio", label: "拇指/掌长比", value: thumbPalmRatio, unit: "ratio", theoryBasis: "five_fingers" },
    { featureRef: "palm.pinky_ring_ratio", label: "小指/无名指比", value: pinkyRingRatio, unit: "ratio", theoryBasis: "five_fingers" },
  ];

  return {
    handShape: distances[bestIndex]!.shape,
    shapeConfidence: weights[bestIndex]! / weightSum,
    handedness,
    measurements,
  };
}

const LINE_LABELS: Record<PalmLineMeasurement["line"], string> = {
  life: "生命线",
  head: "智慧线",
  heart: "感情线",
  fate: "命运线",
};

/**
 * Normalizes the vision service's CV line extraction into citable features.
 * Undetected lines contribute a detected=0 marker only — we never fabricate a
 * length/clarity for a line the extractor did not actually find.
 */
export function buildPalmLineFeatures(lines: readonly PalmLineMeasurement[]): MeasuredFeature[] {
  const features: MeasuredFeature[] = [];
  for (const line of lines) {
    features.push({
      featureRef: `palm.${line.line}_line_detected`,
      label: `${LINE_LABELS[line.line]}检出`,
      value: line.detected ? 1 : 0,
      unit: "score",
      theoryBasis: "palm_lines",
    });
    if (line.detected) {
      features.push(
        {
          featureRef: `palm.${line.line}_line_length`,
          label: `${LINE_LABELS[line.line]}长度比`,
          value: line.lengthRatio,
          unit: "ratio",
          theoryBasis: "palm_lines",
        },
        {
          featureRef: `palm.${line.line}_line_clarity`,
          label: `${LINE_LABELS[line.line]}清晰度`,
          value: line.clarityScore,
          unit: "score",
          theoryBasis: "palm_lines",
        },
      );
    }
  }
  return features;
}
