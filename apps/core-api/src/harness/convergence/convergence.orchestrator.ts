import { Inject, Injectable } from "@nestjs/common";
import type { CompatibilityOutput, ConvergenceCheckResult, HarnessContext, ReadingOutput } from "@mianxiang/schema";
import { compatibilityOutputSchema, readingOutputSchema } from "@mianxiang/schema";
import { SchemaValidator } from "./schema-validator.js";
import { CitationValidator } from "./citation-validator.js";
import { PolicyComplianceChecker } from "./policy-compliance-checker.js";
import { ToneChecker } from "./tone-checker.js";

export interface ConvergenceResult {
  converged: boolean;
  checks: ConvergenceCheckResult[];
  output: ReadingOutput | CompatibilityOutput | null;
  feedbackForRetry?: string;
}

/**
 * Runs the four Convergence checks in sequence — schema, citation, policy
 * compliance, tone — short-circuiting on the first failure (each later
 * check assumes the output already parses, so running them out of order
 * would throw rather than produce a useful violation). On failure, builds a
 * structured feedback string that the Constraint layer's PromptBuilder
 * appends to the retry prompt.
 */
@Injectable()
export class ConvergenceOrchestrator {
  constructor(
    @Inject(SchemaValidator) private readonly schemaValidator: SchemaValidator,
    @Inject(CitationValidator) private readonly citationValidator: CitationValidator,
    @Inject(PolicyComplianceChecker) private readonly policyComplianceChecker: PolicyComplianceChecker,
    @Inject(ToneChecker) private readonly toneChecker: ToneChecker,
  ) {}

  async run(kind: "reading" | "compatibility", rawOutput: unknown, context: HarnessContext): Promise<ConvergenceResult> {
    const checks: ConvergenceCheckResult[] = [];

    const schemaResult = this.schemaValidator.validate(kind, rawOutput);
    checks.push(schemaResult);
    if (!schemaResult.passed) {
      return { converged: false, checks, output: null, feedbackForRetry: `Schema validation failed: ${schemaResult.detail}` };
    }

    const schema = kind === "reading" ? readingOutputSchema : compatibilityOutputSchema;
    const output = schema.parse(rawOutput) as ReadingOutput | CompatibilityOutput;

    const citationResult = this.citationValidator.validate(kind, output, context);
    checks.push(citationResult);
    if (!citationResult.passed) {
      return { converged: false, checks, output: null, feedbackForRetry: `Citation validation failed: ${citationResult.detail}` };
    }

    const policyResult = await this.policyComplianceChecker.check(kind, output);
    checks.push(policyResult);
    if (!policyResult.passed) {
      const violationSummary = policyResult.violations.map((v) => `[${v.category}] "${v.matchedText}"`).join("; ");
      return {
        converged: false,
        checks,
        output: null,
        feedbackForRetry: `Policy compliance failed — remove these banned claims: ${violationSummary}`,
      };
    }

    const toneResult = this.toneChecker.check(kind, output);
    checks.push(toneResult);
    if (!toneResult.passed) {
      return { converged: false, checks, output: null, feedbackForRetry: `Tone check failed: ${toneResult.detail}` };
    }

    return { converged: true, checks, output };
  }
}
