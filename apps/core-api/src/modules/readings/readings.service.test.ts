import { beforeAll, describe, expect, it, vi } from "vitest";
import type { FeatureSnapshot, PalmFeatureSnapshot } from "@mianxiang/schema";
import { NotFoundException } from "@nestjs/common";
import { ReadingsService } from "./readings.service.js";
import type { PrismaService } from "../../common/prisma.service.js";
import type { HarnessPipeline } from "../../harness/harness.pipeline.js";
import { VALID_READING } from "../../../test/fixtures/harness-adversarial/reading-payloads.js";

beforeAll(() => {
  process.env.ANTHROPIC_API_KEY = "test-key-for-unit-tests";
});

const FACE_CAPTURE = "11111111-1111-4111-8111-111111111111";
const PALM_CAPTURE = "22222222-2222-4222-8222-222222222222";

function faceSnapshot(): FeatureSnapshot {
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

function palmSnapshot(): PalmFeatureSnapshot {
  return {
    snapshotId: "660e8400-e29b-41d4-a716-446655440000",
    palm: {
      handShape: "jin",
      shapeConfidence: 0.7,
      handedness: "right",
      measurements: [{ featureRef: "palm.aspect_ratio", label: "l", value: 1.1, unit: "ratio", theoryBasis: "wuxing_hand" }],
    },
    computedAt: new Date().toISOString(),
    visionServiceVersion: "hand_landmarker_v1",
    ruleEngineVersion: "0.1.0",
  };
}

function buildFakes(harnessStatus: "succeeded" | "fail_closed") {
  const readingsCreated: Record<string, unknown>[] = [];
  const captures = new Map<string, { id: string; kind: string; featureSnapshot: { id: string; derivedFeatures: unknown } }>([
    [FACE_CAPTURE, { id: FACE_CAPTURE, kind: "face", featureSnapshot: { id: "snap-face", derivedFeatures: faceSnapshot() } }],
    [PALM_CAPTURE, { id: PALM_CAPTURE, kind: "palm", featureSnapshot: { id: "snap-palm", derivedFeatures: palmSnapshot() } }],
  ]);

  const prisma = {
    faceCapture: {
      findFirst: vi.fn().mockImplementation(({ where }: { where: { id: string; kind: string } }) => {
        const capture = captures.get(where.id);
        return Promise.resolve(capture && capture.kind === where.kind ? capture : null);
      }),
    },
    harnessRun: { create: vi.fn().mockResolvedValue({ id: "33333333-3333-4333-8333-333333333333" }) },
    reading: {
      create: vi.fn().mockImplementation((args: { data: Record<string, unknown> }) => {
        readingsCreated.push(args.data);
        return Promise.resolve({ id: "44444444-4444-4444-8444-444444444444", ...args.data });
      }),
      findFirst: vi.fn(),
    },
  } as unknown as PrismaService;

  const harness = {
    runReading: vi.fn().mockResolvedValue({
      runId: "55555555-5555-4555-8555-555555555555",
      kind: "reading",
      status: harnessStatus,
      attempts: [{ attemptNumber: 1, modelId: "m", rawOutput: {}, convergenceResults: [], converged: harnessStatus === "succeeded" }],
      output: harnessStatus === "succeeded" ? VALID_READING : null,
    }),
  } as unknown as HarnessPipeline;

  const credits = {
    consume: vi.fn().mockResolvedValue(undefined),
    refundConsumption: vi.fn().mockResolvedValue(undefined),
  };
  const push = { notifyResultReady: vi.fn().mockResolvedValue(undefined) };

  const service = new ReadingsService(prisma, harness, credits as never, push as never);
  return { service, harness, credits, push, readingsCreated };
}

const BASE = { userId: "u1", locale: "zh-CN" as const, platformSurface: "web" as const };

describe("ReadingsService.createReading", () => {
  it("charge-then-keep on success: consume called once, NO refund, push fired", async () => {
    const { service, credits, push } = buildFakes("succeeded");
    const result = await service.createReading({ ...BASE, captureId: FACE_CAPTURE });

    expect(result.status).toBe("succeeded");
    expect(credits.consume).toHaveBeenCalledTimes(1);
    expect(credits.consume).toHaveBeenCalledWith("u1", 1, "reading_consumed");
    expect(credits.refundConsumption).not.toHaveBeenCalled();
    expect(push.notifyResultReady).toHaveBeenCalledTimes(1);
  });

  it("charge-then-reverse on fail_closed: the user never pays for a withheld result", async () => {
    const { service, credits, push, readingsCreated } = buildFakes("fail_closed");
    const result = await service.createReading({ ...BASE, captureId: FACE_CAPTURE });

    expect(result.status).toBe("failed_closed");
    expect(result.output).toBeNull();
    expect(credits.consume).toHaveBeenCalledTimes(1);
    expect(credits.refundConsumption).toHaveBeenCalledWith("u1", 1);
    expect(push.notifyResultReady).not.toHaveBeenCalled();
    expect(readingsCreated[0]).not.toHaveProperty("output"); // no draft leaks
  });

  it("combined reading persists the palm snapshot link and forwards palm data to the harness", async () => {
    const { service, harness, readingsCreated } = buildFakes("succeeded");
    await service.createReading({ ...BASE, captureId: FACE_CAPTURE, palmCaptureId: PALM_CAPTURE });

    expect(readingsCreated[0]?.palmSnapshotId).toBe("snap-palm");
    const harnessArgs = (harness.runReading as ReturnType<typeof vi.fn>).mock.calls[0]!;
    expect(harnessArgs[2]?.palm?.handShape).toBe("jin");
  });

  it("rejects a palm capture passed as the face capture (kind mismatch) BEFORE charging", async () => {
    const { service, credits } = buildFakes("succeeded");
    await expect(service.createReading({ ...BASE, captureId: PALM_CAPTURE })).rejects.toThrow(NotFoundException);
    expect(credits.consume).not.toHaveBeenCalled();
  });

  it("rejects a face capture passed as the palm capture (kind mismatch) BEFORE charging", async () => {
    const { service, credits } = buildFakes("succeeded");
    await expect(
      service.createReading({ ...BASE, captureId: FACE_CAPTURE, palmCaptureId: FACE_CAPTURE }),
    ).rejects.toThrow(NotFoundException);
    expect(credits.consume).not.toHaveBeenCalled();
  });
});
