import { Injectable } from "@nestjs/common";
import type {
  FeatureSnapshot,
  HarnessContext,
  MeasuredFeature,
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
  buildForReading(snapshot: FeatureSnapshot, locale: SupportedLocale): HarnessContext {
    return Object.freeze({
      kind: "reading",
      locale,
      features: allMeasuredFeatures(snapshot),
      policyVersion: CURRENT_POLICY_VERSION.version,
    });
  }

  buildForCompatibility(
    snapshotA: FeatureSnapshot,
    snapshotB: FeatureSnapshot,
    relationshipMode: RelationshipMode,
    locale: SupportedLocale,
  ): HarnessContext {
    const featuresA = allMeasuredFeatures(snapshotA);
    const featuresB = allMeasuredFeatures(snapshotB);

    const signals = computeCompatibilitySignals(
      snapshotA.wuxing.faceShape as WuxingFaceShape,
      snapshotB.wuxing.faceShape as WuxingFaceShape,
      featuresA,
      featuresB,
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
