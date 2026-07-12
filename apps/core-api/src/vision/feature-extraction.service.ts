import { randomUUID } from "node:crypto";
import { Injectable } from "@nestjs/common";
import type {
  FaceLandmarks,
  FeatureSnapshot,
  HandLandmarks,
  PalmFeatureSnapshot,
  PalmLineMeasurement,
} from "@mianxiang/schema";
import { featureSnapshotSchema, palmFeatureSnapshotSchema } from "@mianxiang/schema";
import {
  buildPalmLineFeatures,
  computePalmFeatures,
  computeSantingRatios,
  computeShierGongFeatures,
  computeWuxingFeatures,
  computeWuyanRatios,
} from "@mianxiang/rule-engine";

export const RULE_ENGINE_VERSION = "0.1.0";

/**
 * Bridges the vision-service's raw 468-point landmarks into the validated
 * FeatureSnapshot that is the ONLY thing the Harness pipeline ever sees
 * (the raw photo never crosses this boundary). Output is re-validated
 * against featureSnapshotSchema before returning so a rule-engine bug can
 * never leak a malformed snapshot into persisted state or the LLM context.
 */
@Injectable()
export class FeatureExtractionService {
  extract(landmarks: FaceLandmarks): FeatureSnapshot {
    const points = landmarks.points;

    const snapshot: FeatureSnapshot = {
      snapshotId: randomUUID(),
      santingWuyan: [...computeSantingRatios(points), ...computeWuyanRatios(points)],
      shierGong: computeShierGongFeatures(points),
      wuxing: computeWuxingFeatures(points),
      computedAt: new Date().toISOString(),
      visionServiceVersion: landmarks.modelVersion,
      ruleEngineVersion: RULE_ENGINE_VERSION,
    };

    return featureSnapshotSchema.parse(snapshot);
  }

  /** Palm counterpart of extract(): 21-point hand geometry (五行手型/指比)
   *  plus the CV line measurements, re-validated against the shared contract. */
  extractPalm(landmarks: HandLandmarks, lines: readonly PalmLineMeasurement[] | null): PalmFeatureSnapshot {
    const palm = computePalmFeatures(landmarks.points, landmarks.handedness);
    if (lines && lines.length > 0) {
      palm.measurements.push(...buildPalmLineFeatures(lines));
    }

    const snapshot: PalmFeatureSnapshot = {
      snapshotId: randomUUID(),
      palm,
      computedAt: new Date().toISOString(),
      visionServiceVersion: landmarks.modelVersion,
      ruleEngineVersion: RULE_ENGINE_VERSION,
    };

    return palmFeatureSnapshotSchema.parse(snapshot);
  }
}
