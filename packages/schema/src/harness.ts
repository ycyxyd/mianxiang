import { z } from "zod";
import { measuredFeatureSchema } from "./features.js";
import { readingOutputSchema } from "./reading.js";
import { compatibilityOutputSchema, relationshipModeSchema } from "./compatibility.js";
import { convergenceCheckResultSchema } from "./policy.js";

/**
 * Immutable payload assembled by harness/context/context-builder.service.ts.
 * This — never the raw photo — is what gets sent to the LLM, and it is logged
 * verbatim into HarnessRun.context_payload for audit/reproducibility.
 */
export const harnessContextSchema = z.object({
  kind: z.enum(["reading", "compatibility"]),
  locale: z.enum(["zh-CN", "en", "de"]),
  features: z.array(measuredFeatureSchema).min(1),
  secondPersonFeatures: z.array(measuredFeatureSchema).optional(),
  relationshipMode: relationshipModeSchema.optional(),
  policyVersion: z.string(),
});
export type HarnessContext = z.infer<typeof harnessContextSchema>;

export const harnessAttemptSchema = z.object({
  attemptNumber: z.number().int().min(1),
  modelId: z.string(),
  rawOutput: z.unknown(),
  convergenceResults: z.array(convergenceCheckResultSchema),
  converged: z.boolean(),
  feedbackForRetry: z.string().optional(),
});
export type HarnessAttempt = z.infer<typeof harnessAttemptSchema>;

export const harnessRunStatusSchema = z.enum(["succeeded", "fail_closed"]);

export const harnessRunResultSchema = z.object({
  runId: z.string().uuid(),
  kind: z.enum(["reading", "compatibility"]),
  status: harnessRunStatusSchema,
  attempts: z.array(harnessAttemptSchema).min(1),
  output: z.union([readingOutputSchema, compatibilityOutputSchema]).nullable(),
});
export type HarnessRunResult = z.infer<typeof harnessRunResultSchema>;
