import { randomUUID } from "node:crypto";
import { Inject, Injectable } from "@nestjs/common";
import type {
  FeatureSnapshot,
  HarnessAttempt,
  HarnessContext,
  HarnessRunResult,
  PalmFeatureSnapshot,
  RelationshipMode,
  SupportedLocale,
} from "@mianxiang/schema";
import { compatibilityOutputToolSchema, readingOutputToolSchema } from "@mianxiang/schema";
import { ContextBuilderService } from "./context/context-builder.service.js";
import { PromptBuilderService } from "./constraint/prompt-builder.service.js";
import { AnthropicClientProvider } from "./constraint/anthropic-client.provider.js";
import { ConvergenceOrchestrator } from "./convergence/convergence.orchestrator.js";

/**
 * Orchestration entry point for the Context → Constraint → Convergence
 * harness. This is the central implementation of the project's
 * "harness engineering" architecture requirement: every reading and
 * compatibility report passes through this exact pipeline, with bounded
 * retry-with-feedback and fail-closed behavior when Convergence never
 * succeeds — an unvalidated draft is NEVER returned to a caller.
 */
@Injectable()
export class HarnessPipeline {
  constructor(
    @Inject(ContextBuilderService) private readonly contextBuilder: ContextBuilderService,
    @Inject(PromptBuilderService) private readonly promptBuilder: PromptBuilderService,
    @Inject(AnthropicClientProvider) private readonly anthropicClient: AnthropicClientProvider,
    @Inject(ConvergenceOrchestrator) private readonly convergence: ConvergenceOrchestrator,
  ) {}

  async runReading(
    snapshot: FeatureSnapshot,
    locale: SupportedLocale,
    palm?: PalmFeatureSnapshot,
  ): Promise<HarnessRunResult> {
    const context = this.contextBuilder.buildForReading(snapshot, locale, palm);
    return this.execute("reading", context);
  }

  async runCompatibility(
    snapshotA: FeatureSnapshot,
    snapshotB: FeatureSnapshot,
    relationshipMode: RelationshipMode,
    locale: SupportedLocale,
    palms?: { palmA: PalmFeatureSnapshot; palmB: PalmFeatureSnapshot },
  ): Promise<HarnessRunResult> {
    const context = this.contextBuilder.buildForCompatibility(snapshotA, snapshotB, relationshipMode, locale, palms);
    return this.execute("compatibility", context);
  }

  private async execute(kind: "reading" | "compatibility", context: HarnessContext): Promise<HarnessRunResult> {
    const maxAttempts = this.anthropicClient.maxAttempts;
    const toolSchema = kind === "reading" ? readingOutputToolSchema : compatibilityOutputToolSchema;
    const userMessage = JSON.stringify({
      features: context.features,
      secondPersonFeatures: context.secondPersonFeatures,
      relationshipMode: context.relationshipMode,
    });

    const attempts: HarnessAttempt[] = [];
    let feedback: string | undefined;

    for (let attemptNumber = 1; attemptNumber <= maxAttempts; attemptNumber++) {
      const systemPrompt = this.promptBuilder.buildSystemPrompt(context, feedback);
      const rawOutput = await this.anthropicClient.generateStructured(systemPrompt, userMessage, toolSchema);
      const convergenceResult = await this.convergence.run(kind, rawOutput, context);

      attempts.push({
        attemptNumber,
        modelId: this.anthropicClient.narrativeModel,
        rawOutput,
        convergenceResults: convergenceResult.checks,
        converged: convergenceResult.converged,
        ...(convergenceResult.feedbackForRetry ? { feedbackForRetry: convergenceResult.feedbackForRetry } : {}),
      });

      if (convergenceResult.converged) {
        return {
          runId: randomUUID(),
          kind,
          status: "succeeded",
          attempts,
          output: convergenceResult.output,
        };
      }

      feedback = convergenceResult.feedbackForRetry;
    }

    // Fail-closed: MAX_ATTEMPTS exhausted without a converged output. The raw
    // drafts remain only inside `attempts` (internal audit trail) — callers
    // must treat `output: null` + status "fail_closed" as the only signal
    // and never surface any attempt's rawOutput to the end user.
    return {
      runId: randomUUID(),
      kind,
      status: "fail_closed",
      attempts,
      output: null,
    };
  }
}
