import { z } from "zod";
import { featureRefSchema } from "./features.js";

/**
 * The LLM structured-output contract for a single-person reading. This is the
 * schema the Harness Constraint layer passes to Anthropic's structured-output
 * / tool-use API, and the schema the Convergence layer's schema-validator
 * parses the raw model output against. Getting this wrong breaks type-safety
 * for the whole pipeline (see packages/schema/src/reading.ts note in the plan).
 */
export const traitToneSchema = z.enum(["strength", "growth_area", "neutral_observation"]);
export type TraitTone = z.infer<typeof traitToneSchema>;

export const traitSchema = z.object({
  title: z.string().min(1).max(80),
  narrative: z.string().min(1).max(600),
  tone: traitToneSchema,
  sourceFeatureRefs: z.array(featureRefSchema).min(1),
  // Mirrors measuredFeatureSchema.theoryBasis: combined face+palm (手面相合参)
  // readings cite palm.* features, so traits must be able to declare the
  // palm theory bases too — not mislabel them under a face basis.
  theoryBasis: z.enum(["santing_wuyan", "shier_gong", "wuxing", "wuxing_hand", "five_fingers", "palm_lines"]),
});
export type Trait = z.infer<typeof traitSchema>;

export const readingOutputSchema = z.object({
  summary: z.string().min(1).max(400),
  traits: z.array(traitSchema).min(3).max(8),
  disclaimer: z.string().min(1),
});
export type ReadingOutput = z.infer<typeof readingOutputSchema>;

/** JSON Schema form handed to Anthropic's tool-use structured output — kept as a
 *  literal object (not auto-derived) so the exact wire shape sent to the model
 *  is explicit and reviewable. Field descriptions double as prompt guidance. */
export const readingOutputToolSchema = {
  name: "emit_reading",
  description:
    "Emit a structured, always-constructive personality-trait reading derived strictly from the provided measured facial features.",
  input_schema: {
    type: "object",
    additionalProperties: false,
    required: ["summary", "traits", "disclaimer"],
    properties: {
      summary: { type: "string", maxLength: 400 },
      traits: {
        type: "array",
        minItems: 3,
        maxItems: 8,
        items: {
          type: "object",
          additionalProperties: false,
          required: ["title", "narrative", "tone", "sourceFeatureRefs", "theoryBasis"],
          properties: {
            title: { type: "string", maxLength: 80 },
            narrative: { type: "string", maxLength: 600 },
            tone: { type: "string", enum: ["strength", "growth_area", "neutral_observation"] },
            sourceFeatureRefs: {
              type: "array",
              minItems: 1,
              items: { type: "string" },
              description: "Must exactly match featureRef ids provided in the context — never invent one.",
            },
            theoryBasis: {
              type: "string",
              enum: ["santing_wuyan", "shier_gong", "wuxing", "wuxing_hand", "five_fingers", "palm_lines"],
            },
          },
        },
      },
      disclaimer: { type: "string" },
    },
  },
} as const;
