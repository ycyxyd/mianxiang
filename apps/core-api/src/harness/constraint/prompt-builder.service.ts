import { Injectable } from "@nestjs/common";
import type { HarnessContext } from "@mianxiang/schema";
import { CURRENT_POLICY_VERSION } from "@mianxiang/schema";

const LOCALE_NAME: Record<HarnessContext["locale"], string> = {
  "zh-CN": "Simplified Chinese (简体中文)",
  en: "English",
  de: "German (Deutsch)",
};

/**
 * Constraint layer: builds the Anthropic system prompt that carries the
 * positive-tone policy, the banned-claims list, and the citation
 * requirement. The structural constraint (JSON Schema / tool-use) lives in
 * anthropic-client.provider.ts — this class only owns the natural-language
 * policy text, which is versioned alongside CURRENT_POLICY_VERSION.
 */
@Injectable()
export class PromptBuilderService {
  buildSystemPrompt(context: HarnessContext, retryFeedback?: string): string {
    const bannedList = CURRENT_POLICY_VERSION.bannedClaimCategories.map((c) => `- ${c.replace(/_/g, " ")}`).join("\n");
    const availableRefs = [...context.features, ...(context.secondPersonFeatures ?? [])]
      .map((f) => f.featureRef)
      .filter((ref, i, arr) => arr.indexOf(ref) === i);

    const relationshipLabel: Record<NonNullable<HarnessContext["relationshipMode"]>, string> = {
      new_acquaintance: "two people who just met (新人/初识)",
      friend: "two friends (朋友)",
      colleague: "two colleagues (同事)",
      classmate: "two classmates (同学)",
      romantic: "a romantic couple (恋人)",
      spouse: "a married couple (夫妻)",
      sibling: "siblings (兄弟姐妹)",
    };

    const kindInstructions =
      context.kind === "reading"
        ? "Generate a single-person personality-trait reading derived strictly from the measured facial proportion features provided below. Never reference a second person."
        : `Generate a compatibility reading for ${context.relationshipMode ? relationshipLabel[context.relationshipMode] : "two people"} (Person A and Person B) derived strictly from the measured features and compatibility signals provided below. Tailor the narrative to that declared relationship context. The "constructiveClosing" field is REQUIRED and MUST reframe even a low compatibility signal constructively — never state that two people are simply "incompatible" or discourage the relationship.`;

    const feedbackBlock = retryFeedback
      ? `\n\nYour previous attempt was rejected for the following reason(s) — you MUST fix this in your new response:\n${retryFeedback}`
      : "";

    return `You are the narrative-generation layer of a Chinese-physiognomy-themed personality insight application. You must respond ONLY by calling the provided tool with structured output — never plain text.

LANGUAGE: Write all user-facing text in ${LOCALE_NAME[context.locale]}.

TASK: ${kindInstructions}

STRICT RULES:
1. Every trait/dimension narrative MUST be framed positively or constructively. Even when discussing a "growth_area" tone or a low compatibility signal, phrase it as an opportunity or a balancing quality — never as a flaw, defect, or warning.
2. You MUST NEVER make any of the following kinds of claims, in any language:
${bannedList}
3. Every trait/dimension you emit MUST cite at least one "sourceFeatureRefs" entry, and every ref you cite MUST be exactly one of the featureRef ids listed below. Never invent a featureRef that isn't listed.
4. Do not request, infer, or reference birth date/time, name, ID numbers, or any personal data beyond the measured features provided.

AVAILABLE FEATURE REFS (cite only from this exact list):
${availableRefs.join(", ")}
${feedbackBlock}`;
  }
}
