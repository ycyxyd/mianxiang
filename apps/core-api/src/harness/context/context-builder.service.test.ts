import { describe, expect, it } from "vitest";
import type { FeatureSnapshot } from "@mianxiang/schema";
import { ContextBuilderService } from "./context-builder.service.js";

function snapshot(faceShape: FeatureSnapshot["wuxing"]["faceShape"]): FeatureSnapshot {
  return {
    snapshotId: "550e8400-e29b-41d4-a716-446655440000",
    santingWuyan: [
      { featureRef: "santing.upper_ratio", label: "l", value: 0.33, unit: "ratio", theoryBasis: "santing_wuyan" },
      { featureRef: "santing.middle_ratio", label: "l", value: 0.34, unit: "ratio", theoryBasis: "santing_wuyan" },
      { featureRef: "santing.lower_ratio", label: "l", value: 0.33, unit: "ratio", theoryBasis: "santing_wuyan" },
    ],
    shierGong: [{ featureRef: "shiergong.ming.openness", label: "l", value: 0.2, unit: "ratio", theoryBasis: "shier_gong", palace: "ming" }],
    wuxing: {
      faceShape,
      shapeConfidence: 0.8,
      measurements: [{ featureRef: "wuxing.jaw_angularity", label: "l", value: 0.5, unit: "score", theoryBasis: "wuxing" }],
    },
    computedAt: new Date().toISOString(),
    visionServiceVersion: "0.1.0",
    ruleEngineVersion: "0.1.0",
  };
}

describe("ContextBuilderService.buildForReading", () => {
  it("never includes a raw photo/pixel field, only measured features", () => {
    const builder = new ContextBuilderService();
    const context = builder.buildForReading(snapshot("mu"), "zh-CN");

    expect(context.kind).toBe("reading");
    expect(context.features.length).toBeGreaterThan(0);
    expect(Object.keys(context)).not.toContain("photo");
  });

  it("is frozen (immutable) so downstream code cannot mutate the audited context", () => {
    const builder = new ContextBuilderService();
    const context = builder.buildForReading(snapshot("mu"), "zh-CN");
    expect(Object.isFrozen(context)).toBe(true);
  });
});

describe("ContextBuilderService.buildForCompatibility", () => {
  it("includes both people's features plus derived compatibility signal features", () => {
    const builder = new ContextBuilderService();
    const context = builder.buildForCompatibility(snapshot("mu"), snapshot("tu"), "friendship", "zh-CN");

    expect(context.kind).toBe("compatibility");
    expect(context.secondPersonFeatures?.length).toBeGreaterThan(0);
    const refs = context.features.map((f) => f.featureRef);
    expect(refs).toEqual(
      expect.arrayContaining(["compatibility.wuxing_cycle", "compatibility.santing_balance", "compatibility.temperament_complement"]),
    );
  });
});
