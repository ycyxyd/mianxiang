import type { LandmarkPoint } from "@mianxiang/schema";

export function euclideanDistance(a: LandmarkPoint, b: LandmarkPoint): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/** Vertical-only distance, used for 三庭 (three-court) measurements which are
 *  defined along the face's vertical axis. */
export function verticalDistance(a: LandmarkPoint, b: LandmarkPoint): number {
  return Math.abs(a.y - b.y);
}

/** Horizontal-only distance, used for 五眼 (five-eye) measurements which are
 *  defined along the face's horizontal axis. */
export function horizontalDistance(a: LandmarkPoint, b: LandmarkPoint): number {
  return Math.abs(a.x - b.x);
}

export function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

/** Symmetry deviation: 0 = perfectly symmetric about the face midline, 1 = maximally asymmetric. */
export function symmetryDeviation(sideA: number, sideB: number): number {
  const total = sideA + sideB;
  if (total === 0) return 0;
  return clamp01(Math.abs(sideA - sideB) / total);
}

export function getPoint(points: readonly LandmarkPoint[], index: number): LandmarkPoint {
  const point = points[index];
  if (!point) {
    throw new RangeError(`Landmark index ${index} out of bounds for ${points.length}-point face mesh`);
  }
  return point;
}
