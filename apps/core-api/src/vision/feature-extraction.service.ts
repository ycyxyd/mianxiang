import { randomUUID } from "node:crypto";
import { Injectable } from "@nestjs/common";
import type { FaceLandmarks, FeatureSnapshot } from "@mianxiang/schema";
import { featureSnapshotSchema } from "@mianxiang/schema";
import {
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
}
