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

  it("rejects palm.* citations when the user supplied NO palm capture", () => {
    // 手面相合参 is optional — a face-only context must not let the model
    // pretend it saw palm data.
    const palmCitingReading = {
      summary: "s",
      traits: [
        { title: "t1", narrative: "n", tone: "strength", sourceFeatureRefs: ["santing.middle_ratio"], theoryBasis: "santing_wuyan" },
        { title: "t2", narrative: "n", tone: "neutral_observation", sourceFeatureRefs: ["palm.aspect_ratio"], theoryBasis: "wuxing_hand" },
        { title: "t3", narrative: "n", tone: "growth_area", sourceFeatureRefs: ["wuyan.balance_score"], theoryBasis: "santing_wuyan" },
      ],
      disclaimer: "d",
    };
    const result = validator.validate("reading", palmCitingReading, CONTEXT);
    expect(result.passed).toBe(false);
    expect(result.detail).toMatch(/palm\.aspect_ratio/);
  });

  it("accepts palm.* citations when the combined context includes palm features", () => {
    const combinedContext: HarnessContext = {
      ...CONTEXT,
      features: [
        ...CONTEXT.features,
        { featureRef: "palm.aspect_ratio", label: "l", value: 1.1, unit: "ratio", theoryBasis: "wuxing_hand" },
      ],
    };
    const palmCitingReading = {
      summary: "s",
      traits: [
        { title: "t1", narrative: "n", tone: "strength", sourceFeatureRefs: ["santing.middle_ratio"], theoryBasis: "santing_wuyan" },
        { title: "t2", narrative: "n", tone: "neutral_observation", sourceFeatureRefs: ["palm.aspect_ratio"], theoryBasis: "wuxing_hand" },
        { title: "t3", narrative: "n", tone: "growth_area", sourceFeatureRefs: ["wuyan.balance_score"], theoryBasis: "santing_wuyan" },
      ],
      disclaimer: "d",
    };
    expect(validator.validate("reading", palmCitingReading, combinedContext).passed).toBe(true);
  });
});
