import type { LandmarkPoint, ShierGongFeature } from "@mianxiang/schema";
import { LANDMARK } from "../geometry/landmark-indices.js";
import { euclideanDistance, getPoint, horizontalDistance, symmetryDeviation, verticalDistance } from "../geometry/math.js";

/**
 * 十二宫 (Twelve Palaces): classical physiognomy maps twelve life-domains
 * (wealth, siblings, property, career, ...) onto specific facial regions.
 * Each palace below is reduced to one measurable geometric proxy — a
 * proportion or bilateral-symmetry score for the region classically
 * associated with it. Full classical readings also weigh skin tone/luster
 * and moles, which are out of scope for landmark geometry; see
 * docs/algorithm-theory.md for citations and this simplification's scope.
 */
export function computeShierGongFeatures(points: readonly LandmarkPoint[]): ShierGongFeature[] {
  const foreheadTop = getPoint(points, LANDMARK.foreheadTop);
  const chinBottom = getPoint(points, LANDMARK.chinBottom);
  const faceEdgeA = getPoint(points, LANDMARK.faceEdgeA);
  const faceEdgeB = getPoint(points, LANDMARK.faceEdgeB);
  const glabella = getPoint(points, LANDMARK.glabella);
  const noseBase = getPoint(points, LANDMARK.noseBase);
  const jawA = getPoint(points, LANDMARK.jawA);
  const jawB = getPoint(points, LANDMARK.jawB);

  const faceWidth = euclideanDistance(faceEdgeA, faceEdgeB);
  const faceHeight = euclideanDistance(foreheadTop, chinBottom);
  const jawWidth = euclideanDistance(jawA, jawB);
  const upperCourtHeight = verticalDistance(foreheadTop, glabella);

  if (faceWidth <= 0 || faceHeight <= 0 || jawWidth <= 0) {
    throw new RangeError("Degenerate face geometry while computing shier-gong features");
  }

  const browInnerA = getPoint(points, LANDMARK.browInnerA);
  const browInnerB = getPoint(points, LANDMARK.browInnerB);
  const browTailA = getPoint(points, LANDMARK.browTailA);
  const browTailB = getPoint(points, LANDMARK.browTailB);
  const noseWingA = getPoint(points, LANDMARK.noseWingA);
  const noseWingB = getPoint(points, LANDMARK.noseWingB);
  const eyelidTopA = getPoint(points, LANDMARK.eyelidTopA);
  const eyelidTopB = getPoint(points, LANDMARK.eyelidTopB);
  const underEyeA = getPoint(points, LANDMARK.underEyeA);
  const underEyeB = getPoint(points, LANDMARK.underEyeB);
  const eyeTailA = getPoint(points, LANDMARK.eyeTailA);
  const eyeTailB = getPoint(points, LANDMARK.eyeTailB);
  const noseBridge = getPoint(points, LANDMARK.noseBridge);
  const templeA = getPoint(points, LANDMARK.templeA);
  const templeB = getPoint(points, LANDMARK.templeB);
  const foreheadCenter = getPoint(points, LANDMARK.foreheadCenter);
  const fudeA = getPoint(points, LANDMARK.fudeA);
  const fudeB = getPoint(points, LANDMARK.fudeB);
  const foreheadUpperA = getPoint(points, LANDMARK.foreheadUpperA);
  const foreheadUpperB = getPoint(points, LANDMARK.foreheadUpperB);
  const chinSideA = getPoint(points, LANDMARK.chinSideA);
  const chinSideB = getPoint(points, LANDMARK.chinSideB);

  const browLenA = horizontalDistance(browInnerA, browTailA);
  const browLenB = horizontalDistance(browInnerB, browTailB);
  const tailToEdgeA = horizontalDistance(eyeTailA, faceEdgeA);
  const tailToEdgeB = horizontalDistance(eyeTailB, faceEdgeB);

  const features: ShierGongFeature[] = [
    {
      featureRef: "shiergong.ming.openness",
      label: "命宫（印堂）开阔度",
      palace: "ming",
      value: horizontalDistance(browInnerA, browInnerB) / faceWidth,
      unit: "ratio",
      theoryBasis: "shier_gong",
    },
    {
      featureRef: "shiergong.caibo.fullness",
      label: "财帛宫（鼻头）丰满度",
      palace: "caibo",
      value: horizontalDistance(noseWingA, noseWingB) / faceWidth,
      unit: "ratio",
      theoryBasis: "shier_gong",
    },
    {
      featureRef: "shiergong.xiongdi.symmetry",
      label: "兄弟宫（眉毛）对称度",
      palace: "xiongdi",
      value: 1 - symmetryDeviation(browLenA, browLenB),
      unit: "score",
      theoryBasis: "shier_gong",
    },
    {
      featureRef: "shiergong.tianzhai.proportion",
      label: "田宅宫（眼睑）比例",
      palace: "tianzhai",
      value: verticalDistance(browTailA, eyelidTopA) / faceHeight,
      unit: "ratio",
      theoryBasis: "shier_gong",
    },
    {
      featureRef: "shiergong.nanu.fullness",
      label: "男女宫（卧蚕）丰满度",
      palace: "nanu",
      value: verticalDistance(underEyeA, noseWingA) / faceHeight,
      unit: "ratio",
      theoryBasis: "shier_gong",
    },
    {
      featureRef: "shiergong.nuipu.proportion",
      label: "奴仆宫（腮部）比例",
      palace: "nuipu",
      value: horizontalDistance(chinSideA, chinSideB) / jawWidth,
      unit: "ratio",
      theoryBasis: "shier_gong",
    },
    {
      featureRef: "shiergong.qie.symmetry",
      label: "妻妾宫（鱼尾）对称度",
      palace: "qie",
      value: 1 - symmetryDeviation(tailToEdgeA, tailToEdgeB),
      unit: "score",
      theoryBasis: "shier_gong",
    },
    {
      featureRef: "shiergong.jie.bridge_ratio",
      label: "疾厄宫（山根）比例",
      palace: "jie",
      value: verticalDistance(glabella, noseBridge) / verticalDistance(glabella, noseBase),
      unit: "ratio",
      theoryBasis: "shier_gong",
    },
    {
      featureRef: "shiergong.qianyi.proportion",
      label: "迁移宫（额角）比例",
      palace: "qianyi",
      value: horizontalDistance(templeA, templeB) / faceWidth,
      unit: "ratio",
      theoryBasis: "shier_gong",
    },
    {
      featureRef: "shiergong.guanlu.proportion",
      label: "官禄宫（额中）比例",
      palace: "guanlu",
      value: upperCourtHeight > 0 ? verticalDistance(foreheadTop, foreheadCenter) / upperCourtHeight : 0,
      unit: "ratio",
      theoryBasis: "shier_gong",
    },
    {
      featureRef: "shiergong.fude.proportion",
      label: "福德宫（眉尾上方）比例",
      palace: "fude",
      value: horizontalDistance(fudeA, fudeB) / faceWidth,
      unit: "ratio",
      theoryBasis: "shier_gong",
    },
    {
      featureRef: "shiergong.fumu.symmetry",
      label: "父母宫（日月角）对称度",
      palace: "fumu",
      value:
        1 -
        symmetryDeviation(
          horizontalDistance(foreheadUpperA, glabella),
          horizontalDistance(foreheadUpperB, glabella),
        ),
      unit: "score",
      theoryBasis: "shier_gong",
    },
  ];

  return features;
}
