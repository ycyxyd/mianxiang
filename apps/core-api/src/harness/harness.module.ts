import { Module } from "@nestjs/common";
import { ContextBuilderService } from "./context/context-builder.service.js";
import { PromptBuilderService } from "./constraint/prompt-builder.service.js";
import { AnthropicClientProvider } from "./constraint/anthropic-client.provider.js";
import { SchemaValidator } from "./convergence/schema-validator.js";
import { CitationValidator } from "./convergence/citation-validator.js";
import { PolicyComplianceChecker } from "./convergence/policy-compliance-checker.js";
import { ToneChecker } from "./convergence/tone-checker.js";
import { ConvergenceOrchestrator } from "./convergence/convergence.orchestrator.js";
import { HarnessPipeline } from "./harness.pipeline.js";

@Module({
  providers: [
    ContextBuilderService,
    PromptBuilderService,
    AnthropicClientProvider,
    SchemaValidator,
    CitationValidator,
    PolicyComplianceChecker,
    ToneChecker,
    ConvergenceOrchestrator,
    HarnessPipeline,
  ],
  exports: [HarnessPipeline],
})
export class HarnessModule {}
