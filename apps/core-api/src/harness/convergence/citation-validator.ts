import { Injectable } from "@nestjs/common";
import type { CompatibilityOutput, ConvergenceCheckResult, HarnessContext, ReadingOutput } from "@mianxiang/schema";

/**
 * Rejects any AI output that cites a featureRef which was never actually
 * sent in the HarnessContext — prevents the model from fabricating a
 * measurement to justify a claim (a specific hallucination failure mode
 * for this "every trait must be traceable" design).
 */
@Injectable()
export class CitationValidator {
  validate(
    kind: "reading" | "compatibility",
    output: ReadingOutput | CompatibilityOutput,
    context: HarnessContext,
  ): ConvergenceCheckResult {
    const availableRefs = new Set([
      ...context.features.map((f) => f.featureRef),
      ...(context.secondPersonFeatures ?? []).map((f) => f.featureRef),
    ]);

    const citedEntries = kind === "reading" ? (output as ReadingOutput).traits : (output as CompatibilityOutput).dimensions;

    const invalidRefs: string[] = [];
    for (const entry of citedEntries) {
      for (const ref of entry.sourceFeatureRefs) {
        if (!availableRefs.has(ref)) invalidRefs.push(ref);
      }
    }

    if (invalidRefs.length === 0) {
      return { check: "citation", passed: true, violations: [] };
    }

    return {
      check: "citation",
      passed: false,
      violations: [],
      detail: `Cited featureRef(s) not present in context: ${[...new Set(invalidRefs)].join(", ")}`,
    };
  }
}
