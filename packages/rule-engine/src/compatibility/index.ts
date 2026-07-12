import type { MeasuredFeature, RelationshipMode, WuxingFaceShape, WuxingHandShape } from "@mianxiang/schema";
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

export type CompatibilityDimension =
  | "wuxing_cycle"
  | "santing_balance"
  | "temperament_complement"
  | "wuxing_hand_cycle";

export interface CompatibilitySignal {
  dimension: CompatibilityDimension;
  signalScore: number;
  sourceFeatureRefs: string[];
  detail: Record<string, unknown>;
}

function elementIndex(shape: WuxingFaceShape | WuxingHandShape): number {
  const index = ELEMENT_CYCLE_ORDER.indexOf(shape);
  if (index === -1) throw new RangeError(`Unknown wuxing element: ${shape}`);
  return index;
}

/** Face and hand shapes share the 金木水火土 cycle, so both dimensions run
 *  through this one deterministic scoring function. */
function computeElementCycleSignal(
  shapeA: WuxingFaceShape | WuxingHandShape,
  shapeB: WuxingFaceShape | WuxingHandShape,
  dimension: "wuxing_cycle" | "wuxing_hand_cycle",
  sourceFeatureRef: string,
): CompatibilitySignal {
  const i = elementIndex(shapeA);
  const j = elementIndex(shapeB);

  if (i === j) {
    return {
      dimension,
      signalScore: 0.7,
      sourceFeatureRefs: [sourceFeatureRef],
      detail: { relation: "same_element" satisfies WuxingCycleRelation, shapeA, shapeB },
    };
  }

  const forwardDiff = ((j - i) % 5 + 5) % 5;
  // diff of 1 (or equivalently 4 the other direction) = adjacent in the generation cycle.
  const isGeneration = forwardDiff === 1 || forwardDiff === 4;

  return {
    dimension,
    signalScore: isGeneration ? 0.9 : 0.4,
    sourceFeatureRefs: [sourceFeatureRef],
    detail: {
      relation: (isGeneration ? "generation" : "restraint") satisfies WuxingCycleRelation,
      shapeA,
      shapeB,
    },
  };
}

export function computeWuxingCycleSignal(shapeA: WuxingFaceShape, shapeB: WuxingFaceShape): CompatibilitySignal {
  return computeElementCycleSignal(shapeA, shapeB, "wuxing_cycle", "wuxing.face_shape");
}

export function computeWuxingHandCycleSignal(shapeA: WuxingHandShape, shapeB: WuxingHandShape): CompatibilitySignal {
  return computeElementCycleSignal(shapeA, shapeB, "wuxing_hand_cycle", "palm.hand_shape");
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
  /** Present only when BOTH people supplied a palm capture — the hand-cycle
   *  dimension is never computed one-sided. */
  handShapes?: { handShapeA: WuxingHandShape; handShapeB: WuxingHandShape },
): CompatibilitySignal[] {
  const signals = [
    computeWuxingCycleSignal(shapeA, shapeB),
    computeSantingBalanceSignal(featuresA, featuresB),
    computeTemperamentComplementSignal(featuresA, featuresB),
  ];
  if (handShapes) {
    signals.push(computeWuxingHandCycleSignal(handShapes.handShapeA, handShapes.handShapeB));
  }
  return signals;
}

/**
 * Per-relationship-mode dimension weights (docs/knowledge-base/palmistry.md §7):
 * intimate relations weight the element cycle highest, collaborative relations
 * weight temperament complementarity, kin relations weight structural
 * similarity (三停均衡). Deterministic and audit-logged via Harness Context.
 */
export const RELATIONSHIP_MODE_WEIGHTS: Record<
  RelationshipMode,
  Record<CompatibilityDimension, number>
> = {
  new_acquaintance: { wuxing_cycle: 0.2, santing_balance: 0.2, temperament_complement: 0.4, wuxing_hand_cycle: 0.2 },
  friend: { wuxing_cycle: 0.2, santing_balance: 0.25, temperament_complement: 0.35, wuxing_hand_cycle: 0.2 },
  colleague: { wuxing_cycle: 0.15, santing_balance: 0.25, temperament_complement: 0.4, wuxing_hand_cycle: 0.2 },
  classmate: { wuxing_cycle: 0.2, santing_balance: 0.25, temperament_complement: 0.35, wuxing_hand_cycle: 0.2 },
  romantic: { wuxing_cycle: 0.35, santing_balance: 0.2, temperament_complement: 0.25, wuxing_hand_cycle: 0.2 },
  spouse: { wuxing_cycle: 0.4, santing_balance: 0.2, temperament_complement: 0.2, wuxing_hand_cycle: 0.2 },
  sibling: { wuxing_cycle: 0.25, santing_balance: 0.35, temperament_complement: 0.2, wuxing_hand_cycle: 0.2 },
};

/**
 * Weighted overall signal for the declared relationship mode. Weights of
 * dimensions that are absent (e.g. no palm data → no wuxing_hand_cycle) are
 * renormalized across the dimensions that ARE present.
 */
export function computeWeightedOverallSignal(
  mode: RelationshipMode,
  signals: readonly CompatibilitySignal[],
): { overallScore: number; appliedWeights: Record<string, number> } {
  if (signals.length === 0) throw new RangeError("At least one compatibility signal is required");
  const weights = RELATIONSHIP_MODE_WEIGHTS[mode];

  const presentWeightSum = signals.reduce((sum, s) => sum + weights[s.dimension], 0);
  if (presentWeightSum <= 0) throw new RangeError(`No weights apply for mode ${mode}`);

  const appliedWeights: Record<string, number> = {};
  let overall = 0;
  for (const signal of signals) {
    const normalized = weights[signal.dimension] / presentWeightSum;
    appliedWeights[signal.dimension] = normalized;
    overall += normalized * signal.signalScore;
  }
  return { overallScore: clamp01(overall), appliedWeights };
}
