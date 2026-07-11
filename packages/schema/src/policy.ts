import { z } from "zod";

/**
 * The Convergence layer's policy-compliance-checker rejects any AI output
 * matching one of these categories. This taxonomy is versioned
 * (see policyVersionSchema) and referenced by every HarnessRun for
 * reproducibility/audit purposes.
 */
export const bannedClaimCategorySchema = z.enum([
  "medical_diagnosis",
  "health_prognosis",
  "deterministic_fate",
  "death_or_disaster_prediction",
  "marriage_ending_prediction",
  "financial_promise",
  "sensitive_data_request",
]);
export type BannedClaimCategory = z.infer<typeof bannedClaimCategorySchema>;

export const toneRequirementSchema = z.literal("always_constructive");

export const policyVersionSchema = z.object({
  version: z.string().min(1),
  bannedClaimCategories: z.array(bannedClaimCategorySchema),
  toneRequirement: toneRequirementSchema,
  effectiveDate: z.string().date(),
});
export type PolicyVersion = z.infer<typeof policyVersionSchema>;

export const CURRENT_POLICY_VERSION: PolicyVersion = {
  version: "2026.07.1",
  bannedClaimCategories: [
    "medical_diagnosis",
    "health_prognosis",
    "deterministic_fate",
    "death_or_disaster_prediction",
    "marriage_ending_prediction",
    "financial_promise",
    "sensitive_data_request",
  ],
  toneRequirement: "always_constructive",
  effectiveDate: "2026-07-11",
};

export const policyViolationSchema = z.object({
  category: bannedClaimCategorySchema,
  matchedText: z.string(),
  detector: z.enum(["keyword_scan", "policy_model"]),
});
export type PolicyViolation = z.infer<typeof policyViolationSchema>;

export const convergenceCheckResultSchema = z.object({
  check: z.enum(["schema", "citation", "policy_compliance", "tone"]),
  passed: z.boolean(),
  violations: z.array(policyViolationSchema).default([]),
  detail: z.string().optional(),
});
export type ConvergenceCheckResult = z.infer<typeof convergenceCheckResultSchema>;
