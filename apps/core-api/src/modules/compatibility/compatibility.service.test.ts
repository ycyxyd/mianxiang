import { beforeAll, describe, expect, it, vi } from "vitest";
import type { FeatureSnapshot } from "@mianxiang/schema";
import { CompatibilityService } from "./compatibility.service.js";
import type { PrismaService } from "../../common/prisma.service.js";
import type { HarnessPipeline } from "../../harness/harness.pipeline.js";
import { VALID_LOW_SCORE_COMPATIBILITY } from "../../../test/fixtures/harness-adversarial/compatibility-payloads.js";

beforeAll(() => {
  process.env.ANTHROPIC_API_KEY = "test-key-for-unit-tests";
});

function snapshot(): FeatureSnapshot {
  return {
    snapshotId: "550e8400-e29b-41d4-a716-446655440000",
    santingWuyan: [
      { featureRef: "santing.upper_ratio", label: "l", value: 0.33, unit: "ratio", theoryBasis: "santing_wuyan" },
      { featureRef: "santing.middle_ratio", label: "l", value: 0.34, unit: "ratio", theoryBasis: "santing_wuyan" },
      { featureRef: "santing.lower_ratio", label: "l", value: 0.33, unit: "ratio", theoryBasis: "santing_wuyan" },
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

const CAPTURE_A = "11111111-1111-4111-8111-111111111111";
const CAPTURE_B = "22222222-2222-4222-8222-222222222222";

function buildFakes(harnessStatus: "succeeded" | "fail_closed") {
  const created: Record<string, unknown>[] = [];
  const prisma = {
    faceCapture: {
      findMany: vi.fn().mockResolvedValue([
        { id: CAPTURE_A, featureSnapshot: { id: "snap-a", derivedFeatures: snapshot() } },
        { id: CAPTURE_B, featureSnapshot: { id: "snap-b", derivedFeatures: snapshot() } },
      ]),
    },
    harnessRun: {
      create: vi.fn().mockResolvedValue({ id: "33333333-3333-4333-8333-333333333333" }),
    },
    compatibilityReport: {
      create: vi.fn().mockImplementation((args: { data: Record<string, unknown> }) => {
        created.push(args.data);
        return Promise.resolve({ id: "44444444-4444-4444-8444-444444444444", ...args.data });
      }),
      findFirst: vi.fn(),
    },
  } as unknown as PrismaService;

  const harness = {
    runCompatibility: vi.fn().mockResolvedValue({
      runId: "55555555-5555-4555-8555-555555555555",
      kind: "compatibility",
      status: harnessStatus,
      attempts: [{ attemptNumber: 1, modelId: "m", rawOutput: {}, convergenceResults: [], converged: harnessStatus === "succeeded" }],
      output: harnessStatus === "succeeded" ? VALID_LOW_SCORE_COMPATIBILITY : null,
    }),
  } as unknown as HarnessPipeline;

  const credits = {
    consume: vi.fn().mockResolvedValue(undefined),
    refundConsumption: vi.fn().mockResolvedValue(undefined),
  };

  const push = { notifyResultReady: vi.fn().mockResolvedValue(undefined) };

  return { prisma, harness, created, credits, push };
}

describe("CompatibilityService.createReport", () => {
  it("persists and returns a converged report", async () => {
    const { prisma, harness, credits, push } = buildFakes("succeeded");
    const service = new CompatibilityService(prisma, harness, credits as never, push as never);

    const result = await service.createReport({
      userId: "u1",
      captureIdA: CAPTURE_A,
      captureIdB: CAPTURE_B,
      relationshipMode: "friend",
      locale: "zh-CN",
    });

    expect(result.status).toBe("succeeded");
    expect(result.output).toEqual(VALID_LOW_SCORE_COMPATIBILITY);
    expect(credits.consume).toHaveBeenCalledWith("u1", 2, "compatibility_consumed");
    expect(credits.refundConsumption).not.toHaveBeenCalled();
  });

  it("fail_closed run persists WITHOUT output — no draft ever reaches the user-readable field", async () => {
    const { prisma, harness, created, credits, push } = buildFakes("fail_closed");
    const service = new CompatibilityService(prisma, harness, credits as never, push as never);

    const result = await service.createReport({
      userId: "u1",
      captureIdA: CAPTURE_A,
      captureIdB: CAPTURE_B,
      relationshipMode: "romantic",
      locale: "zh-CN",
    });

    expect(result.status).toBe("failed_closed");
    expect(result.output).toBeNull();
    expect(created[0]).not.toHaveProperty("output");
    expect(created[0]?.status).toBe("failed_closed");
    // charge-then-reverse: nobody pays for a withheld result
    expect(credits.consume).toHaveBeenCalledTimes(1);
    expect(credits.refundConsumption).toHaveBeenCalledWith("u1", 2);
  });

  it("rejects using the same capture twice", async () => {
    const { prisma, harness, credits, push } = buildFakes("succeeded");
    const service = new CompatibilityService(prisma, harness, credits as never, push as never);

    await expect(
      service.createReport({
        userId: "u1",
        captureIdA: CAPTURE_A,
        captureIdB: CAPTURE_A,
        relationshipMode: "friend",
        locale: "zh-CN",
      }),
    ).rejects.toThrow(/different captures/);
  });
});
