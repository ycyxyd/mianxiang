import { randomUUID } from "node:crypto";
import { BadRequestException, ForbiddenException, Inject, Injectable, UnprocessableEntityException } from "@nestjs/common";
import type { FeatureSnapshot, PalmFeatureSnapshot, PlatformSurface } from "@mianxiang/schema";
import { PrismaService } from "../../common/prisma.service.js";
import { VisionClientService } from "../../vision/vision-client.service.js";
import { FeatureExtractionService, RULE_ENGINE_VERSION } from "../../vision/feature-extraction.service.js";
import { STORAGE_PROVIDER_TOKEN, type StorageProvider } from "../../providers/storage/storage-provider.interface.js";

const RETENTION_DAYS = 30;

const SURFACE_TO_DB = {
  "weixin-mp": "weixin_mp",
  web: "web",
  "app-android": "app_android",
  "app-ios": "app_ios",
  "app-harmony": "app_harmony",
} as const;

const EXTRACTION_FAILURE_MESSAGES: Record<string, string> = {
  no_face_detected: "未检测到人脸，请上传一张清晰的正面照片。",
  multiple_faces_detected: "检测到多张人脸，单人分析请上传只包含一个人的照片。",
  no_hand_detected: "未检测到手掌，请上传一张掌心朝向镜头、五指自然张开的照片。",
  multiple_hands_detected: "检测到多只手，请一次只拍摄一只手的掌心。",
  low_quality: "照片清晰度不足，请在光线充足处重新拍摄。",
};

export interface CreateCaptureResult {
  captureId: string;
  snapshotId: string;
}

/**
 * Upload → moderation/quality gate → landmark extraction → feature snapshot,
 * all in one transaction-ish flow: the photo is only persisted to storage
 * once landmarks extract successfully, so storage never accumulates
 * unusable images, and every FaceCapture row is guaranteed to have its
 * LandmarkFeatureSnapshot (the plan's 1—1 relation).
 */
@Injectable()
export class CapturesService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(VisionClientService) private readonly visionClient: VisionClientService,
    @Inject(FeatureExtractionService) private readonly featureExtraction: FeatureExtractionService,
    @Inject(STORAGE_PROVIDER_TOKEN) private readonly storage: StorageProvider,
  ) {}

  async createCapture(params: {
    userId: string;
    consentRecordId: string;
    platformSurface: PlatformSurface;
    captureSource: "upload" | "camera";
    /** face photo (面相) or palm photo (手相) — selects the extraction path. */
    kind: "face" | "palm";
    imageBuffer: Buffer;
    contentType: string;
  }): Promise<CreateCaptureResult> {
    const consent = await this.prisma.consentRecord.findFirst({
      where: { id: params.consentRecordId, userId: params.userId, revokedAt: null },
    });
    if (!consent) {
      throw new ForbiddenException(
        "No active consent record found — the consent flow must be completed before uploading a photo.",
      );
    }

    if (!["image/jpeg", "image/png", "image/webp"].includes(params.contentType)) {
      throw new BadRequestException(`Unsupported content type ${params.contentType}; use JPEG, PNG, or WebP.`);
    }

    const filename = `capture.${params.contentType.split("/")[1]}`;

    let snapshot: FeatureSnapshot | PalmFeatureSnapshot;
    let visionServiceVersion: string;
    if (params.kind === "palm") {
      const extraction = await this.visionClient.extractPalmLandmarks(params.imageBuffer, filename, params.contentType);
      if (extraction.status !== "ok" || !extraction.landmarks) {
        throw new UnprocessableEntityException({
          code: extraction.status,
          message: EXTRACTION_FAILURE_MESSAGES[extraction.status] ?? extraction.message ?? "Extraction failed.",
        });
      }
      snapshot = this.featureExtraction.extractPalm(extraction.landmarks, extraction.lines);
      visionServiceVersion = extraction.landmarks.modelVersion;
    } else {
      const extraction = await this.visionClient.extractLandmarks(params.imageBuffer, filename, params.contentType);
      if (extraction.status !== "ok" || !extraction.landmarks) {
        throw new UnprocessableEntityException({
          code: extraction.status,
          message: EXTRACTION_FAILURE_MESSAGES[extraction.status] ?? extraction.message ?? "Extraction failed.",
        });
      }
      snapshot = this.featureExtraction.extract(extraction.landmarks);
      visionServiceVersion = snapshot.visionServiceVersion;
    }

    const objectKey = `captures/${params.userId}/${randomUUID()}.${params.contentType.split("/")[1]}`;
    await this.storage.upload(objectKey, params.imageBuffer, params.contentType);

    const retentionExpiresAt = new Date(Date.now() + RETENTION_DAYS * 24 * 60 * 60 * 1000);

    const capture = await this.prisma.faceCapture.create({
      data: {
        userId: params.userId,
        consentRecordId: params.consentRecordId,
        kind: params.kind,
        storageObjectKey: objectKey,
        captureSource: params.captureSource,
        platformSurface: SURFACE_TO_DB[params.platformSurface],
        moderationStatus: "approved",
        retentionExpiresAt,
        featureSnapshot: {
          create: {
            derivedFeatures: snapshot as object,
            visionServiceVersion,
            ruleEngineVersion: RULE_ENGINE_VERSION,
          },
        },
      },
      include: { featureSnapshot: true },
    });

    return { captureId: capture.id, snapshotId: capture.featureSnapshot!.id };
  }
}
