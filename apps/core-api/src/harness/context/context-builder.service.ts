import { Injectable } from "@nestjs/common";
import type {
  FeatureSnapshot,
  HarnessContext,
  MeasuredFeature,
  PalmFeatureSnapshot,
  RelationshipMode,
  SupportedLocale,
  WuxingFaceShape,
} from "@mianxiang/schema";
import { allMeasuredFeatures, CURRENT_POLICY_VERSION } from "@mianxiang/schema";
import { computeCompatibilitySignals, computeWeightedOverallSignal } from "@mianxiang/rule-engine";

/**
 * Context assembly layer of the Harness pipeline (see harness.pipeline.ts).
 * Only ever consumes already-validated FeatureSnapshot DTOs — the type
 * signature makes it structurally impossible to pass a raw photo/pixel
 * buffer through to the LLM. Output is immutable and gets logged verbatim
 * into HarnessRun.context_payload for audit/reproducibility.
 */
@Injectable()
export class ContextBuilderService {
  buildForReading(snapshot: FeatureSnapshot, locale: SupportedLocale, palm?: PalmFeatureSnapshot): HarnessContext {
    // 手面相合参: palm features (五行手型/指比/掌纹线) simply extend the citable
    // feature list — the same citation-validator rules apply to palm.* refs.
    const features = [...allMeasuredFeatures(snapshot), ...(palm ? palmFeatureList(palm) : [])];
    return Object.freeze({
      kind: "reading",
      locale,
      features,
      policyVersion: CURRENT_POLICY_VERSION.version,
    });
  }

  buildForCompatibility(
    snapshotA: FeatureSnapshot,
    snapshotB: FeatureSnapshot,
    relationshipMode: RelationshipMode,
    locale: SupportedLocale,
    palms?: { palmA: PalmFeatureSnapshot; palmB: PalmFeatureSnapshot },
  ): HarnessContext {
    const featuresA = [...allMeasuredFeatures(snapshotA), ...(palms ? palmFeatureList(palms.palmA) : [])];
    const featuresB = [...allMeasuredFeatures(snapshotB), ...(palms ? palmFeatureList(palms.palmB) : [])];

    const signals = computeCompatibilitySignals(
      snapshotA.wuxing.faceShape as WuxingFaceShape,
      snapshotB.wuxing.faceShape as WuxingFaceShape,
      featuresA,
      featuresB,
      palms ? { handShapeA: palms.palmA.palm.handShape, handShapeB: palms.palmB.palm.handShape } : undefined,
    );

    const theoryBasisFor = (dimension: string): MeasuredFeature["theoryBasis"] => {
      if (dimension === "santing_balance") return "santing_wuyan";
      if (dimension === "wuxing_hand_cycle") return "wuxing_hand";
      return "wuxing";
    };

    const signalFeatures: MeasuredFeature[] = signals.map((signal) => ({
      featureRef: `compatibility.${signal.dimension}`,
      label: `兼容性信号：${signal.dimension}`,
      value: signal.signalScore,
      unit: "score",
      theoryBasis: theoryBasisFor(signal.dimension),
    }));

    // Deterministic relationship-mode weighting (rule engine, audit-logged) —
    // the LLM narrates this score, it never computes its own.
    const { overallScore } = computeWeightedOverallSignal(relationshipMode, signals);
    signalFeatures.push({
      featureRef: "compatibility.overall_weighted",
      label: `兼容性加权总信号（关系:${relationshipMode}）`,
      value: overallScore,
      unit: "score",
      theoryBasis: "wuxing",
    });

    return Object.freeze({
      kind: "compatibility",
      locale,
      features: [...featuresA, ...signalFeatures],
      secondPersonFeatures: featuresB,
      relationshipMode,
      policyVersion: CURRENT_POLICY_VERSION.version,
    });
  }
}

/** Palm snapshot → citable feature list, including the hand-shape class
 *  itself so narratives can reference the 五行手型 conclusion directly. */
function palmFeatureList(palm: PalmFeatureSnapshot): MeasuredFeature[] {
  return [
    ...palm.palm.measurements,
    {
      featureRef: "palm.hand_shape_confidence",
      label: `五行手型置信度（${palm.palm.handShape}）`,
      value: palm.palm.shapeConfidence,
      unit: "score",
      theoryBasis: "wuxing_hand",
    },
  ];
}
