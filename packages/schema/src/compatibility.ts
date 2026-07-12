import { z } from "zod";
import { featureRefSchema } from "./features.js";

/**
 * Relationship context for a multi-person report. Users must declare the
 * relation before matching; each mode has its own deterministic dimension
 * weighting in the rule engine (docs/knowledge-base/palmistry.md §7).
 * 新人=new_acquaintance, 朋友=friend, 同事=colleague, 同学=classmate,
 * 恋人=romantic, 夫妻=spouse, 兄弟姐妹=sibling.
 */
export const relationshipModeSchema = z.enum([
  "new_acquaintance",
  "friend",
  "colleague",
  "classmate",
  "romantic",
  "spouse",
  "sibling",
]);
export type RelationshipMode = z.infer<typeof relationshipModeSchema>;

export const compatibilityDimensionKindSchema = z.enum([
  "wuxing_cycle",
  "santing_balance",
  "temperament_complement",
  /** Present only when BOTH people supplied a palm capture. */
  "wuxing_hand_cycle",
]);
export type CompatibilityDimensionKind = z.infer<typeof compatibilityDimensionKindSchema>;

export const compatibilityDimensionSchema = z.object({
  dimension: compatibilityDimensionKindSchema,
  signalScore: z.number().min(0).max(1),
  narrative: z.string().min(1).max(500),
  sourceFeatureRefs: z.array(featureRefSchema).min(1),
});
export type CompatibilityDimension = z.infer<typeof compatibilityDimensionSchema>;

export const compatibilityOutputSchema = z.object({
  relationshipMode: relationshipModeSchema,
  overallNarrative: z.string().min(1).max(500),
  dimensions: z.array(compatibilityDimensionSchema).min(1),
  /** Always present, always a constructive reframe — required even (especially)
   *  when signalScore values are low. Enforced by the Convergence tone-checker. */
  constructiveClosing: z.string().min(1).max(400),
  disclaimer: z.string().min(1),
});
export type CompatibilityOutput = z.infer<typeof compatibilityOutputSchema>;

export const compatibilityOutputToolSchema = {
  name: "emit_compatibility_report",
  description:
    "Emit a structured, always-constructive compatibility narrative derived strictly from the provided five-element/proportion compatibility signals for two people. Even a low signalScore must be reframed constructively in constructiveClosing — never a blunt negative verdict.",
  input_schema: {
    type: "object",
    additionalProperties: false,
    required: ["relationshipMode", "overallNarrative", "dimensions", "constructiveClosing", "disclaimer"],
    properties: {
      relationshipMode: {
        type: "string",
        enum: ["new_acquaintance", "friend", "colleague", "classmate", "romantic", "spouse", "sibling"],
      },
      overallNarrative: { type: "string", maxLength: 500 },
      dimensions: {
        type: "array",
        minItems: 1,
        items: {
          type: "object",
          additionalProperties: false,
          required: ["dimension", "signalScore", "narrative", "sourceFeatureRefs"],
          properties: {
            dimension: {
              type: "string",
              enum: ["wuxing_cycle", "santing_balance", "temperament_complement", "wuxing_hand_cycle"],
            },
            signalScore: { type: "number", minimum: 0, maximum: 1 },
            narrative: { type: "string", maxLength: 500 },
            sourceFeatureRefs: { type: "array", minItems: 1, items: { type: "string" } },
          },
        },
      },
      constructiveClosing: { type: "string", maxLength: 400 },
      disclaimer: { type: "string" },
    },
  },
} as const;
