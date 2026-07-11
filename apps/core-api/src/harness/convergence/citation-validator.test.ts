import { describe, expect, it } from "vitest";
import type { HarnessContext } from "@mianxiang/schema";
import { CitationValidator } from "./citation-validator.js";
import { VALID_READING, FABRICATED_CITATION_READING } from "../../../test/fixtures/harness-adversarial/reading-payloads.js";

const CONTEXT: HarnessContext = {
  kind: "reading",
  locale: "zh-CN",
  features: [
    { featureRef: "santing.middle_ratio", label: "l", value: 0.33, unit: "ratio", theoryBasis: "santing_wuyan" },
    { featureRef: "shiergong.ming.openness", label: "l", value: 0.2, unit: "ratio", theoryBasis: "shier_gong" },
    { featureRef: "wuyan.balance_score", label: "l", value: 0.9, unit: "score", theoryBasis: "santing_wuyan" },
  ],
  policyVersion: "2026.07.1",
};

describe("CitationValidator", () => {
  const validator = new CitationValidator();

  it("passes when every cited featureRef exists in the context", () => {
    const result = validator.validate("reading", VALID_READING, CONTEXT);
    expect(result.passed).toBe(true);
  });

  it("rejects a fabricated featureRef not present in the context", () => {
    const result = validator.validate("reading", FABRICATED_CITATION_READING, CONTEXT);
    expect(result.passed).toBe(false);
    expect(result.detail).toMatch(/nonexistent\.made_up_feature/);
  });
});
