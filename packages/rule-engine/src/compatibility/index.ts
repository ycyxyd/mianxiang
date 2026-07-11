import type { MeasuredFeature, WuxingFaceShape } from "@mianxiang/schema";
import { clamp01 } from "../geometry/math.js";

/**
 * 五行相生相克 (Five-Element Generation/Restraint Cycle): elements ordered
 * 木→火→土→金→水→木 form the generation cycle (each generates its successor);
 * the restraint cycle skips one step (木克土, 土克水, 水克火, 火克金, 金克木).
 * This module computes a raw deterministic compatibility *signal* only — it
 * is Harness Context input, never user-facing text. The Harness's LLM
 * narrative layer is solely responsible for framing, and its Convergence
 * tone-checker enforces a constructive reframe even when signalScore is low
 * (e.g. a restraint relation must never be presented as a flat "incompatible"
 * verdict).
 */
const ELEMENT_CYCLE_ORDER: WuxingFaceShape[] = ["mu", "huo", "tu", "jin", "shui"];

export type WuxingCycleRelation = "same_element" | "generation" | "restraint";

export interface CompatibilitySignal {
  dimension: "wuxing_cycle" | "santing_balance" | "temperament_complement";
  signalScore: number;
  sourceFeatureRefs: string[];
  detail: Record<string, unknown>;
}

function elementIndex(shape: WuxingFaceShape): number {
  const index = ELEMENT_CYCLE_ORDER.indexOf(shape);
  if (index === -1) throw new RangeError(`Unknown wuxing face shape: ${shape}`);
  return index;
}

export function computeWuxingCycleSignal(shapeA: WuxingFaceShape, shapeB: WuxingFaceShape): CompatibilitySignal {
  const i = elementIndex(shapeA);
  const j = elementIndex(shapeB);

  if (i === j) {
    return {
      dimension: "wuxing_cycle",
      signalScore: 0.7,
      sourceFeatureRefs: ["wuxing.face_shape"],
      detail: { relation: "same_element" satisfies WuxingCycleRelation, shapeA, shapeB },
    };
  }

  const forwardDiff = ((j - i) % 5 + 5) % 5;
  // diff of 1 (or equivalently 4 the other direction) = adjacent in the generation cycle.
  const isGeneration = forwardDiff === 1 || forwardDiff === 4;

  return {
    dimension: "wuxing_cycle",
    signalScore: isGeneration ? 0.9 : 0.4,
    sourceFeatureRefs: ["wuxing.face_shape"],
    detail: {
      relation: (isGeneration ? "generation" : "restraint") satisfies WuxingCycleRelation,
      shapeA,
      shapeB,
    },
  };
}

const SANTING_REFS = ["santing.upper_ratio", "santing.middle_ratio", "santing.lower_ratio"];

export function computeSantingBalanceSignal(
  featuresA: readonly MeasuredFeature[],
  featuresB: readonly MeasuredFeature[],
): CompatibilitySignal {
  const valueFor = (features: readonly MeasuredFeature[], ref: string): number => {
    const found = features.find((f) => f.featureRef === ref);
    if (!found) throw new RangeError(`Missing required santing feature ${ref} for compatibility computation`);
    return found.value;
  };

  const diffs = SANTING_REFS.map((ref) => Math.abs(valueFor(featuresA, ref) - valueFor(featuresB, ref)));
  const meanDiff = diffs.reduce((a, b) => a + b, 0) / diffs.length;

  return {
    dimension: "santing_balance",
    signalScore: clamp01(1 - meanDiff * 3),
    sourceFeatureRefs: SANTING_REFS,
    detail: { meanDiff },
  };
}

const ANGULARITY_REF = "wuxing.jaw_angularity";

export function computeTemperamentComplementSignal(
  featuresA: readonly MeasuredFeature[],
  featuresB: readonly MeasuredFeature[],
): CompatibilitySignal {
  const angularityA = featuresA.find((f) => f.featureRef === ANGULARITY_REF)?.value;
  const angularityB = featuresB.find((f) => f.featureRef === ANGULARITY_REF)?.value;
  if (angularityA === undefined || angularityB === undefined) {
    throw new RangeError(`Missing required ${ANGULARITY_REF} feature for compatibility computation`);
  }

  return {
    dimension: "temperament_complement",
    signalScore: clamp01(1 - Math.abs(angularityA - angularityB)),
    sourceFeatureRefs: [ANGULARITY_REF],
    detail: { angularityA, angularityB },
  };
}

export function computeCompatibilitySignals(
  shapeA: WuxingFaceShape,
  shapeB: WuxingFaceShape,
  featuresA: readonly MeasuredFeature[],
  featuresB: readonly MeasuredFeature[],
): CompatibilitySignal[] {
  return [
    computeWuxingCycleSignal(shapeA, shapeB),
    computeSantingBalanceSignal(featuresA, featuresB),
    computeTemperamentComplementSignal(featuresA, featuresB),
  ];
}
