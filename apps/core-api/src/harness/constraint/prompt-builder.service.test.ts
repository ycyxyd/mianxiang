import { describe, expect, it } from "vitest";
import type { HarnessContext } from "@mianxiang/schema";
import { PromptBuilderService } from "./prompt-builder.service.js";

const FEATURES: HarnessContext["features"] = [
  { featureRef: "santing.middle_ratio", label: "l", value: 0.33, unit: "ratio", theoryBasis: "santing_wuyan" },
  { featureRef: "palm.aspect_ratio", label: "l", value: 1.1, unit: "ratio", theoryBasis: "wuxing_hand" },
];

function readingContext(locale: HarnessContext["locale"] = "zh-CN"): HarnessContext {
  return { kind: "reading", locale, features: FEATURES, policyVersion: "2026.07.1" };
}

function compatibilityContext(mode: NonNullable<HarnessContext["relationshipMode"]>): HarnessContext {
  return {
    kind: "compatibility",
    locale: "zh-CN",
    features: FEATURES,
    secondPersonFeatures: [
      { featureRef: "wuxing.jaw_angularity", label: "l", value: 0.5, unit: "score", theoryBasis: "wuxing" },
    ],
    relationshipMode: mode,
    policyVersion: "2026.07.1",
  };
}

describe("PromptBuilderService", () => {
  const builder = new PromptBuilderService();

  it("lists every available featureRef exactly once (incl. second person, deduped)", () => {
    const prompt = builder.buildSystemPrompt(compatibilityContext("friend"));
    expect(prompt).toContain("santing.middle_ratio");
    expect(prompt).toContain("palm.aspect_ratio");
    expect(prompt).toContain("wuxing.jaw_angularity");
    // dedupe: refs list is comma-joined; each appears once
    expect(prompt.split("santing.middle_ratio").length - 1).toBe(1);
  });

  it("embeds the banned-claim categories from the versioned policy", () => {
    const prompt = builder.buildSystemPrompt(readingContext());
    expect(prompt).toMatch(/medical/i);
    expect(prompt).toMatch(/MUST NEVER/);
  });

  it("targets the requested language", () => {
    expect(builder.buildSystemPrompt(readingContext("de"))).toMatch(/LANGUAGE: Write all user-facing text in German/i);
    expect(builder.buildSystemPrompt(readingContext("zh-CN"))).toMatch(/LANGUAGE: .*Chinese/i);
  });

  it("has a human-readable label for EVERY relationship mode (no raw enum leaks into the prompt)", () => {
    const modes = ["new_acquaintance", "friend", "colleague", "classmate", "romantic", "spouse", "sibling"] as const;
    for (const mode of modes) {
      const prompt = builder.buildSystemPrompt(compatibilityContext(mode));
      // The raw snake_case token must never appear as the relationship wording.
      expect(prompt, mode).not.toContain(`Generate a compatibility reading for ${mode} `);
      expect(prompt, mode).toMatch(/Generate a compatibility reading for .*(couple|friends|colleagues|classmates|siblings|just met)/i);
      expect(prompt, mode).toContain("constructiveClosing");
    }
  });

  it("appends retry feedback verbatim in a MUST-fix block", () => {
    const prompt = builder.buildSystemPrompt(readingContext(), "citation check failed: nonexistent.ref");
    expect(prompt).toContain("previous attempt was rejected");
    expect(prompt).toContain("citation check failed: nonexistent.ref");
    // and its absence leaves no dangling block
    expect(builder.buildSystemPrompt(readingContext())).not.toContain("previous attempt was rejected");
  });
});
