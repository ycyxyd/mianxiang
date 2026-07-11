import type { LandmarkPoint, MeasuredFeature, WuxingFaceShape, WuxingFeatures } from "@mianxiang/schema";
import { LANDMARK } from "../geometry/landmark-indices.js";
import { euclideanDistance, getPoint } from "../geometry/math.js";

/**
 * 五行 (Five Elements) face-shape classification. Classical physiognomy texts
 * describe five archetypal face shapes — 木 (Wood, elongated), 火 (Fire, wide
 * forehead tapering to a pointed chin), 土 (Earth, broad and square), 金
 * (Metal, defined rectangular proportions), 水 (Water, round and soft) — each
 * associated with an element and temperament. This module reduces each shape
 * to three measurable geometric axes (width/height ratio, jaw/forehead
 * taper ratio, jaw angularity) and classifies via nearest-prototype matching.
 * This is a documented simplification of a tradition that also considers
 * skin tone/texture, which landmark geometry alone cannot capture — see
 * docs/algorithm-theory.md for the full theoretical citation and caveats.
 */

interface ShapePrototype {
  shape: WuxingFaceShape;
  widthHeightRatio: number;
  jawForeheadRatio: number;
  angularity: number;
}

const PROTOTYPES: ShapePrototype[] = [
  { shape: "mu", widthHeightRatio: 0.62, jawForeheadRatio: 0.85, angularity: 0.55 }, // 木
  { shape: "huo", widthHeightRatio: 0.72, jawForeheadRatio: 0.68, angularity: 0.35 }, // 火
  { shape: "tu", widthHeightRatio: 0.85, jawForeheadRatio: 1.0, angularity: 0.75 }, // 土
  { shape: "jin", widthHeightRatio: 0.78, jawForeheadRatio: 0.95, angularity: 0.65 }, // 金
  { shape: "shui", widthHeightRatio: 0.88, jawForeheadRatio: 0.9, angularity: 0.5 }, // 水
];

const SOFTMAX_TEMPERATURE = 0.15;

function angleAtVertex(vertex: LandmarkPoint, a: LandmarkPoint, b: LandmarkPoint): number {
  const v1 = { x: a.x - vertex.x, y: a.y - vertex.y };
  const v2 = { x: b.x - vertex.x, y: b.y - vertex.y };
  const dot = v1.x * v2.x + v1.y * v2.y;
  const mag1 = Math.hypot(v1.x, v1.y);
  const mag2 = Math.hypot(v2.x, v2.y);
  if (mag1 === 0 || mag2 === 0) return 0;
  const cos = Math.min(1, Math.max(-1, dot / (mag1 * mag2)));
  return Math.acos(cos);
}

export function computeWuxingFeatures(points: readonly LandmarkPoint[]): WuxingFeatures {
  const foreheadTop = getPoint(points, LANDMARK.foreheadTop);
  const chinBottom = getPoint(points, LANDMARK.chinBottom);
  const faceEdgeA = getPoint(points, LANDMARK.faceEdgeA);
  const faceEdgeB = getPoint(points, LANDMARK.faceEdgeB);
  const jawA = getPoint(points, LANDMARK.jawA);
  const jawB = getPoint(points, LANDMARK.jawB);
  const templeA = getPoint(points, LANDMARK.templeA);
  const templeB = getPoint(points, LANDMARK.templeB);

  const faceHeight = euclideanDistance(foreheadTop, chinBottom);
  const faceWidth = euclideanDistance(faceEdgeA, faceEdgeB);
  const jawWidth = euclideanDistance(jawA, jawB);
  const foreheadWidth = euclideanDistance(templeA, templeB);

  if (faceHeight <= 0 || foreheadWidth <= 0) {
    throw new RangeError("Degenerate face geometry while computing wuxing features");
  }

  const widthHeightRatio = faceWidth / faceHeight;
  const jawForeheadRatio = jawWidth / foreheadWidth;
  const angularity = angleAtVertex(chinBottom, jawA, jawB) / Math.PI;

  const distances = PROTOTYPES.map((p) => ({
    shape: p.shape,
    distance: Math.hypot(
      widthHeightRatio - p.widthHeightRatio,
      jawForeheadRatio - p.jawForeheadRatio,
      angularity - p.angularity,
    ),
  }));

  const weights = distances.map((d) => Math.exp(-d.distance / SOFTMAX_TEMPERATURE));
  const weightSum = weights.reduce((a, b) => a + b, 0);
  const probabilities = weights.map((w) => w / weightSum);

  let bestIndex = 0;
  for (let i = 1; i < distances.length; i++) {
    if ((distances[i]?.distance ?? Infinity) < (distances[bestIndex]?.distance ?? Infinity)) bestIndex = i;
  }

  const measurements: MeasuredFeature[] = [
    { featureRef: "wuxing.width_height_ratio", label: "面部宽高比", value: widthHeightRatio, unit: "ratio", theoryBasis: "wuxing" },
    { featureRef: "wuxing.jaw_forehead_ratio", label: "下颌/额宽比", value: jawForeheadRatio, unit: "ratio", theoryBasis: "wuxing" },
    { featureRef: "wuxing.jaw_angularity", label: "下颌棱角度", value: angularity, unit: "score", theoryBasis: "wuxing" },
  ];

  return {
    faceShape: distances[bestIndex]!.shape,
    shapeConfidence: probabilities[bestIndex]!,
    measurements,
  };
}
