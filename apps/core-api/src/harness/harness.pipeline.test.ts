import { beforeAll, describe, expect, it, vi } from "vitest";
import type { FeatureSnapshot } from "@mianxiang/schema";
import { HarnessPipeline } from "./harness.pipeline.js";
import { ContextBuilderService } from "./context/context-builder.service.js";
import { PromptBuilderService } from "./constraint/prompt-builder.service.js";
import { AnthropicClientProvider } from "./constraint/anthropic-client.provider.js";
import { SchemaValidator } from "./convergence/schema-validator.js";
import { CitationValidator } from "./convergence/citation-validator.js";
import { PolicyComplianceChecker } from "./convergence/policy-compliance-checker.js";
import { ToneChecker } from "./convergence/tone-checker.js";
import { ConvergenceOrchestrator } from "./convergence/convergence.orchestrator.js";
import { VALID_READING, FABRICATED_CITATION_READING, MALFORMED_JSON_RAW } from "../../test/fixtures/harness-adversarial/reading-payloads.js";

beforeAll(() => {
  process.env.ANTHROPIC_API_KEY = "test-key-for-unit-tests";
  process.env.HARNESS_MAX_ATTEMPTS = "3";
});

function buildSnapshot(): FeatureSnapshot {
  return {
    snapshotId: "550e8400-e29b-41d4-a716-446655440000",
    santingWuyan: [
      { featureRef: "santing.upper_ratio", label: "l", value: 0.33, unit: "ratio", theoryBasis: "santing_wuyan" },
      { featureRef: "santing.middle_ratio", label: "l", value: 0.34, unit: "ratio", theoryBasis: "santing_wuyan" },
      { featureRef: "santing.lower_ratio", label: "l", value: 0.33, unit: "ratio", theoryBasis: "santing_wuyan" },
      { featureRef: "wuyan.balance_score", label: "l", value: 0.9, unit: "score", theoryBasis: "santing_wuyan" },
    ],
    shierGong: [{ featureRef: "shiergong.ming.openness", label: "l", value: 0.2, unit: "ratio", theoryBasis: "shier_gong", palace: "ming" }],
    wuxing: {
      faceShape: "mu",
      shapeConfidence: 0.8,
      measurements: [{ featureRef: "wuxing.jaw_angularity", label: "l", value: 0.5, unit: "score", theoryBasis: "wuxing" }],
    },
    computedAt: new Date().toISOString(),
    visionServiceVersion: "0.1.0",
    ruleEngineVersion: "0.1.0",
  };
}

function buildPipeline(anthropicClient: AnthropicClientProvider): HarnessPipeline {
  const contextBuilder = new ContextBuilderService();
  const promptBuilder = new PromptBuilderService();
  const convergence = new ConvergenceOrchestrator(
    new SchemaValidator(),
    new CitationValidator(),
    new PolicyComplianceChecker(anthropicClient),
    new ToneChecker(),
  );
  return new HarnessPipeline(contextBuilder, promptBuilder, anthropicClient, convergence);
}

/** Mocks generateStructured to branch on which tool is being called: the
 *  narrative tool (draws from draftQueue) vs the policy-model tool (always
 *  reports clean, since these tests exercise citation/schema convergence,
 *  not the policy layer — that's covered in policy-compliance-checker.test.ts). */
function mockAnthropicClient(draftQueue: unknown[]): AnthropicClientProvider {
  const client = new AnthropicClientProvider({} as never);
  vi.spyOn(client, "generateStructured").mockImplementation(async (_sys, _msg, toolSchema) => {
    if (toolSchema.name === "report_policy_violations") return { violations: [] };
    return draftQueue.shift();
  });
  return client;
}

describe("HarnessPipeline.runReading", () => {
  it("succeeds immediately when the first attempt converges", async () => {
    const client = mockAnthropicClient([VALID_READING]);
    const pipeline = buildPipeline(client);

    const result = await pipeline.runReading(buildSnapshot(), "zh-CN");

    expect(result.status).toBe("succeeded");
    expect(result.attempts).toHaveLength(1);
    expect(result.output).toEqual(VALID_READING);
  });

  it("retries with feedback after a citation failure, then succeeds", async () => {
    const client = mockAnthropicClient([FABRICATED_CITATION_READING, VALID_READING]);
    const pipeline = buildPipeline(client);

    const result = await pipeline.runReading(buildSnapshot(), "zh-CN");

    expect(result.status).toBe("succeeded");
    expect(result.attempts).toHaveLength(2);
    expect(result.attempts[0]?.converged).toBe(false);
    expect(result.attempts[0]?.feedbackForRetry).toMatch(/Citation validation failed/);
    expect(result.attempts[1]?.converged).toBe(true);
  });

  it("fails closed after exhausting MAX_ATTEMPTS — never returns an unvalidated output", async () => {
    const client = mockAnthropicClient([MALFORMED_JSON_RAW, MALFORMED_JSON_RAW, MALFORMED_JSON_RAW]);
    const pipeline = buildPipeline(client);

    const result = await pipeline.runReading(buildSnapshot(), "zh-CN");

    expect(result.status).toBe("fail_closed");
    expect(result.output).toBeNull();
    expect(result.attempts).toHaveLength(3);
    expect(result.attempts.every((a) => !a.converged)).toBe(true);
  });
});
