import { describe, expect, it, vi } from "vitest";
import { BadRequestException, ForbiddenException, UnprocessableEntityException } from "@nestjs/common";
import { CapturesService } from "./captures.service.js";
import type { PrismaService } from "../../common/prisma.service.js";
import type { VisionClientService } from "../../vision/vision-client.service.js";
import type { FeatureExtractionService } from "../../vision/feature-extraction.service.js";
import type { StorageProvider } from "../../providers/storage/storage-provider.interface.js";

const CONSENT_ID = "11111111-1111-4111-8111-111111111111";

function buildFakes(options?: { consent?: boolean; faceStatus?: string; palmStatus?: string }) {
  const consent = options?.consent ?? true;
  const created: Record<string, unknown>[] = [];

  const prisma = {
    consentRecord: { findFirst: vi.fn().mockResolvedValue(consent ? { id: CONSENT_ID } : null) },
    faceCapture: {
      create: vi.fn().mockImplementation((args: { data: Record<string, unknown> }) => {
        created.push(args.data);
        return Promise.resolve({ id: "cap-1", featureSnapshot: { id: "snap-1" } });
      }),
    },
  } as unknown as PrismaService;

  const visionClient = {
    extractLandmarks: vi.fn().mockResolvedValue(
      options?.faceStatus === "ok" || options?.faceStatus === undefined
        ? { status: "ok", landmarks: { modelVersion: "face_landmarker_v2" } }
        : { status: options.faceStatus, landmarks: null },
    ),
    extractPalmLandmarks: vi.fn().mockResolvedValue(
      options?.palmStatus === "ok" || options?.palmStatus === undefined
        ? { status: "ok", landmarks: { modelVersion: "hand_landmarker_v1" }, lines: [] }
        : { status: options.palmStatus, landmarks: null, lines: null },
    ),
  } as unknown as VisionClientService;

  const featureExtraction = {
    extract: vi.fn().mockReturnValue({ snapshotId: "s", visionServiceVersion: "face_landmarker_v2" }),
    extractPalm: vi.fn().mockReturnValue({ snapshotId: "s", visionServiceVersion: "hand_landmarker_v1" }),
  } as unknown as FeatureExtractionService;

  const storage = {
    upload: vi.fn().mockResolvedValue(undefined),
    getSignedUrl: vi.fn(),
    delete: vi.fn(),
  } as unknown as StorageProvider;

  const service = new CapturesService(prisma, visionClient, featureExtraction, storage);
  return { service, prisma, visionClient, featureExtraction, storage, created };
}

const BASE_PARAMS = {
  userId: "u1",
  consentRecordId: CONSENT_ID,
  platformSurface: "web" as const,
  captureSource: "upload" as const,
  imageBuffer: Buffer.from("fake-jpeg-bytes"),
  contentType: "image/jpeg",
};

describe("CapturesService.createCapture", () => {
  it("refuses without active consent — vision and storage are never touched", async () => {
    const { service, visionClient, storage } = buildFakes({ consent: false });
    await expect(service.createCapture({ ...BASE_PARAMS, kind: "face" })).rejects.toThrow(ForbiddenException);
    expect((visionClient.extractLandmarks as ReturnType<typeof vi.fn>).mock.calls).toHaveLength(0);
    expect((storage.upload as ReturnType<typeof vi.fn>).mock.calls).toHaveLength(0);
  });

  it("rejects unsupported content types before any processing", async () => {
    const { service, visionClient } = buildFakes();
    await expect(
      service.createCapture({ ...BASE_PARAMS, kind: "face", contentType: "application/pdf" }),
    ).rejects.toThrow(BadRequestException);
    expect((visionClient.extractLandmarks as ReturnType<typeof vi.fn>).mock.calls).toHaveLength(0);
  });

  it("failed extraction means the photo is NEVER persisted to storage (ordering guarantee)", async () => {
    const { service, storage } = buildFakes({ faceStatus: "no_face_detected" });
    const err = await service.createCapture({ ...BASE_PARAMS, kind: "face" }).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(UnprocessableEntityException);
    expect((err as UnprocessableEntityException).getResponse()).toMatchObject({ code: "no_face_detected" });
    expect((storage.upload as ReturnType<typeof vi.fn>).mock.calls).toHaveLength(0);
  });

  it("face kind routes to the face pipeline and persists kind=face", async () => {
    const { service, visionClient, featureExtraction, storage, created } = buildFakes();
    const result = await service.createCapture({ ...BASE_PARAMS, kind: "face" });

    expect(result).toEqual({ captureId: "cap-1", snapshotId: "snap-1" });
    expect((visionClient.extractLandmarks as ReturnType<typeof vi.fn>).mock.calls).toHaveLength(1);
    expect((featureExtraction.extract as ReturnType<typeof vi.fn>).mock.calls).toHaveLength(1);
    expect((storage.upload as ReturnType<typeof vi.fn>).mock.calls).toHaveLength(1);
    expect(created[0]?.kind).toBe("face");
  });

  it("palm kind routes to the palm pipeline and persists kind=palm", async () => {
    const { service, visionClient, featureExtraction, created } = buildFakes();
    await service.createCapture({ ...BASE_PARAMS, kind: "palm" });

    expect((visionClient.extractPalmLandmarks as ReturnType<typeof vi.fn>).mock.calls).toHaveLength(1);
    expect((visionClient.extractLandmarks as ReturnType<typeof vi.fn>).mock.calls).toHaveLength(0);
    expect((featureExtraction.extractPalm as ReturnType<typeof vi.fn>).mock.calls).toHaveLength(1);
    expect(created[0]?.kind).toBe("palm");
  });

  it("palm extraction failures carry the palm-specific guidance code", async () => {
    const { service } = buildFakes({ palmStatus: "no_hand_detected" });
    const err = await service.createCapture({ ...BASE_PARAMS, kind: "palm" }).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(UnprocessableEntityException);
    expect((err as UnprocessableEntityException).getResponse()).toMatchObject({ code: "no_hand_detected" });
  });
});
