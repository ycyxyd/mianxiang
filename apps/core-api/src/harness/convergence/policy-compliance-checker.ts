import { Inject, Injectable } from "@nestjs/common";
import type { CompatibilityOutput, ConvergenceCheckResult, PolicyViolation, ReadingOutput } from "@mianxiang/schema";
import { bannedClaimCategorySchema } from "@mianxiang/schema";
import { AnthropicClientProvider } from "../constraint/anthropic-client.provider.js";
import { BANNED_PHRASE_LEXICON } from "./banned-phrase-lexicon.js";

function flattenOutputText(kind: "reading" | "compatibility", output: ReadingOutput | CompatibilityOutput): string {
  if (kind === "reading") {
    const r = output as ReadingOutput;
    return [r.summary, ...r.traits.map((t) => `${t.title} ${t.narrative}`), r.disclaimer].join(" ");
  }
  const c = output as CompatibilityOutput;
  return [c.overallNarrative, ...c.dimensions.map((d) => d.narrative), c.constructiveClosing, c.disclaimer].join(" ");
}

const POLICY_CHECK_TOOL = {
  name: "report_policy_violations",
  description:
    "Report any banned-claim-category violations found in the text. Return an empty array if the text is fully compliant.",
  input_schema: {
    type: "object" as const,
    additionalProperties: false,
    required: ["violations"],
    properties: {
      violations: {
        type: "array",
        items: {
          type: "object",
          additionalProperties: false,
          required: ["category", "matchedText"],
          properties: {
            category: { type: "string", enum: bannedClaimCategorySchema.options },
            matchedText: { type: "string" },
          },
        },
      },
    },
  },
};

/**
 * Two-layer Convergence policy check: a fast deterministic keyword scan
 * (catches obvious violations cheaply), then — only if the keyword scan is
 * clean — a secondary pass using a cheaper Anthropic model to catch nuanced
 * violations that dodge exact phrase matches (e.g. paraphrased medical
 * claims). Both layers must pass for the overall check to pass.
 */
@Injectable()
export class PolicyComplianceChecker {
  constructor(@Inject(AnthropicClientProvider) private readonly anthropicClient: AnthropicClientProvider) {}

  scanKeywords(text: string): PolicyViolation[] {
    const normalized = text.toLowerCase();
    const violations: PolicyViolation[] = [];

    for (const [category, phrases] of Object.entries(BANNED_PHRASE_LEXICON)) {
      for (const phrase of phrases) {
        if (normalized.includes(phrase.toLowerCase())) {
          violations.push({
            category: category as PolicyViolation["category"],
            matchedText: phrase,
            detector: "keyword_scan",
          });
        }
      }
    }

    return violations;
  }

  private async checkWithPolicyModel(text: string): Promise<PolicyViolation[]> {
    const raw = await this.anthropicClient.generateStructured(
      "You are a strict content-policy classifier for a personality-insight application. Identify any of the banned claim categories present in the user-supplied text. Be conservative: only flag clear violations, not stylistic phrasing.",
      text,
      POLICY_CHECK_TOOL,
      this.anthropicClient.policyModel,
    );

    const parsed = raw as { violations?: { category: string; matchedText: string }[] };
    return (parsed.violations ?? []).map((v) => ({
      category: v.category as PolicyViolation["category"],
      matchedText: v.matchedText,
      detector: "policy_model" as const,
    }));
  }

  async check(kind: "reading" | "compatibility", output: ReadingOutput | CompatibilityOutput): Promise<ConvergenceCheckResult> {
    const text = flattenOutputText(kind, output);

    const keywordViolations = this.scanKeywords(text);
    if (keywordViolations.length > 0) {
      return { check: "policy_compliance", passed: false, violations: keywordViolations };
    }

    const modelViolations = await this.checkWithPolicyModel(text);
    return {
      check: "policy_compliance",
      passed: modelViolations.length === 0,
      violations: modelViolations,
    };
  }
}
