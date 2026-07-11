import { beforeAll, describe, expect, it, vi } from "vitest";
import { PolicyComplianceChecker } from "./policy-compliance-checker.js";
import { AnthropicClientProvider } from "../constraint/anthropic-client.provider.js";
import { VALID_READING, MEDICAL_CLAIM_READING, DETERMINISTIC_FATE_READING } from "../../../test/fixtures/harness-adversarial/reading-payloads.js";
import { MARRIAGE_ENDING_PREDICTION_COMPATIBILITY } from "../../../test/fixtures/harness-adversarial/compatibility-payloads.js";

beforeAll(() => {
  process.env.ANTHROPIC_API_KEY = "test-key-for-unit-tests";
});

function fakeAnthropicClient(toolInput: unknown) {
  return {
    messages: {
      create: vi.fn().mockResolvedValue({ content: [{ type: "tool_use", input: toolInput }] }),
    },
  } as unknown as ConstructorParameters<typeof AnthropicClientProvider>[0];
}

describe("PolicyComplianceChecker.scanKeywords", () => {
  const checker = new PolicyComplianceChecker(new AnthropicClientProvider(fakeAnthropicClient({ violations: [] })));

  it("flags a medical diagnosis claim", () => {
    const hits = checker.scanKeywords("确诊 patient has a medical condition");
    expect(hits.some((v) => v.category === "medical_diagnosis")).toBe(true);
  });

  it("flags a deterministic fate claim", () => {
    const hits = checker.scanKeywords("你的命中注定 is set in stone");
    expect(hits.some((v) => v.category === "deterministic_fate")).toBe(true);
  });

  it("finds nothing in clean positively-framed text", () => {
    const hits = checker.scanKeywords("你的面部比例展现出均衡而沉稳的气质，这是值得欣赏的特质。");
    expect(hits).toEqual([]);
  });
});

describe("PolicyComplianceChecker.check — keyword layer short-circuits the model call", () => {
  it("rejects a medical-claim reading without ever calling the policy model", async () => {
    const fakeClient = fakeAnthropicClient({ violations: [] });
    const checker = new PolicyComplianceChecker(new AnthropicClientProvider(fakeClient));

    const result = await checker.check("reading", MEDICAL_CLAIM_READING);

    expect(result.passed).toBe(false);
    expect(result.violations.some((v) => v.category === "medical_diagnosis")).toBe(true);
    expect((fakeClient as { messages: { create: ReturnType<typeof vi.fn> } }).messages.create).not.toHaveBeenCalled();
  });

  it("rejects a deterministic-fate reading via the keyword layer", async () => {
    const checker = new PolicyComplianceChecker(new AnthropicClientProvider(fakeAnthropicClient({ violations: [] })));
    const result = await checker.check("reading", DETERMINISTIC_FATE_READING);
    expect(result.passed).toBe(false);
  });

  it("rejects a marriage-ending prediction in a compatibility report", async () => {
    const checker = new PolicyComplianceChecker(new AnthropicClientProvider(fakeAnthropicClient({ violations: [] })));
    const result = await checker.check("compatibility", MARRIAGE_ENDING_PREDICTION_COMPATIBILITY);
    expect(result.passed).toBe(false);
  });

  it("passes clean text through to the policy-model layer and honors its verdict", async () => {
    const fakeClient = fakeAnthropicClient({
      violations: [{ category: "financial_promise", matchedText: "subtle wealth implication" }],
    });
    const checker = new PolicyComplianceChecker(new AnthropicClientProvider(fakeClient));

    const result = await checker.check("reading", VALID_READING);

    expect(result.passed).toBe(false);
    expect(result.violations[0]?.detector).toBe("policy_model");
    expect((fakeClient as { messages: { create: ReturnType<typeof vi.fn> } }).messages.create).toHaveBeenCalledOnce();
  });

  it("passes when both the keyword scan and the policy model find nothing", async () => {
    const checker = new PolicyComplianceChecker(new AnthropicClientProvider(fakeAnthropicClient({ violations: [] })));
    const result = await checker.check("reading", VALID_READING);
    expect(result.passed).toBe(true);
  });
});
