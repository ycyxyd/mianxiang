import { z } from "zod";

/**
 * `featureRef` is the stable id every downstream LLM trait must cite back to
 * (see reading.ts / compatibility.ts `sourceFeatureRefs`). The Convergence
 * layer's citation-validator rejects any AI output that cites a ref not
 * present in the HarnessContext that was actually sent.
 */
export const featureRefSchema = z
  .string()
  .regex(/^[a-z0-9]+(\.[a-z0-9_]+)+$/, "featureRef must look like 'domain.metric' e.g. 'santing.upper_ratio'");
export type FeatureRef = z.infer<typeof featureRefSchema>;

export const measuredFeatureSchema = z.object({
  featureRef: featureRefSchema,
  label: z.string().min(1),
  value: z.number(),
  unit: z.enum(["ratio", "degree", "score"]),
  theoryBasis: z.enum([
    "santing_wuyan",
    "shier_gong",
    "wuxing",
    // Palm-reading bases — see docs/knowledge-base/palmistry.md
    "wuxing_hand",
    "five_fingers",
    "palm_lines",
  ]),
});
export type MeasuredFeature = z.infer<typeof measuredFeatureSchema>;

export const wuxingFaceShapeSchema = z.enum(["jin", "mu", "shui", "huo", "tu"]);
export type WuxingFaceShape = z.infer<typeof wuxingFaceShapeSchema>;

export const wuxingFeaturesSchema = z.object({
  faceShape: wuxingFaceShapeSchema,
  shapeConfidence: z.number().min(0).max(1),
  measurements: z.array(measuredFeatureSchema).min(1),
});
export type WuxingFeatures = z.infer<typeof wuxingFeaturesSchema>;

export const shierGongPalaceSchema = z.enum([
  "ming", // 命宫
  "caibo", // 财帛宫
  "xiongdi", // 兄弟宫
  "tianzhai", // 田宅宫
  "nanu", // 男女宫
  "nuipu", // 奴仆宫
  "qie", // 妻妾宫
  "jie", // 疾厄宫
  "qianyi", // 迁移宫
  "guanlu", // 官禄宫
  "fude", // 福德宫
  "fumu", // 父母宫
]);
export type ShierGongPalace = z.infer<typeof shierGongPalaceSchema>;

export const shierGongFeatureSchema = measuredFeatureSchema.extend({
  palace: shierGongPalaceSchema,
});
export type ShierGongFeature = z.infer<typeof shierGongFeatureSchema>;

export const featureSnapshotSchema = z.object({
  snapshotId: z.string().uuid(),
  santingWuyan: z.array(measuredFeatureSchema).min(1),
  shierGong: z.array(shierGongFeatureSchema).min(1),
  wuxing: wuxingFeaturesSchema,
  computedAt: z.string().datetime(),
  visionServiceVersion: z.string().min(1),
  ruleEngineVersion: z.string().min(1),
});
export type FeatureSnapshot = z.infer<typeof featureSnapshotSchema>;

/** Flattens a FeatureSnapshot into the featureRef -> value lookup the Harness Context needs. */
export function allMeasuredFeatures(snapshot: FeatureSnapshot): MeasuredFeature[] {
  return [...snapshot.santingWuyan, ...snapshot.shierGong, ...snapshot.wuxing.measurements];
}
