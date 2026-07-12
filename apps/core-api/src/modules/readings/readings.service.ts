import { Inject, Injectable, NotFoundException } from "@nestjs/common";
import type { PalmFeatureSnapshot, ReadingOutput, SupportedLocale } from "@mianxiang/schema";
import { featureSnapshotSchema, palmFeatureSnapshotSchema } from "@mianxiang/schema";
import { PrismaService } from "../../common/prisma.service.js";
import { HarnessPipeline } from "../../harness/harness.pipeline.js";
import { CURRENT_POLICY_VERSION } from "@mianxiang/schema";
import { CreditsService } from "../credits/credits.service.js";
import { READING_CREDIT_COST } from "../orders/skus.js";
import { PushService } from "../push/push.service.js";

const LOCALE_TO_DB = { "zh-CN": "zh_CN", en: "en", de: "de" } as const;

export interface ReadingResult {
  readingId: string;
  status: "succeeded" | "failed_closed";
  output: ReadingOutput | null;
}

/**
 * Orchestrates a single-person reading: loads the persisted (already
 * validated) feature snapshot, runs the Harness pipeline, persists the
 * full HarnessRun audit trail, and only ever exposes converged output.
 * A fail_closed run persists with output=null — the drafts live solely
 * inside HarnessRun.attempts for internal debugging, exactly as the plan's
 * fail-closed requirement specifies.
 */
@Injectable()
export class ReadingsService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(HarnessPipeline) private readonly harness: HarnessPipeline,
    @Inject(CreditsService) private readonly credits: CreditsService,
    @Inject(PushService) private readonly push: PushService,
  ) {}

  async createReading(params: {
    userId: string;
    captureId: string;
    /** Optional palm capture for a combined face+palm (手面相合参) reading. */
    palmCaptureId?: string;
    locale: SupportedLocale;
    platformSurface: "weixin-mp" | "web" | "app-android" | "app-ios" | "app-harmony";
  }): Promise<ReadingResult> {
    const capture = await this.prisma.faceCapture.findFirst({
      where: { id: params.captureId, userId: params.userId, kind: "face", deletedAt: null },
      include: { featureSnapshot: true },
    });
    if (!capture?.featureSnapshot) {
      throw new NotFoundException("Capture not found (or its data has been deleted).");
    }

    const snapshot = featureSnapshotSchema.parse(capture.featureSnapshot.derivedFeatures);

    let palm: { snapshotId: string; parsed: PalmFeatureSnapshot } | undefined;
    if (params.palmCaptureId) {
      const palmCapture = await this.prisma.faceCapture.findFirst({
        where: { id: params.palmCaptureId, userId: params.userId, kind: "palm", deletedAt: null },
        include: { featureSnapshot: true },
      });
      if (!palmCapture?.featureSnapshot) {
        throw new NotFoundException("Palm capture not found (or its data has been deleted).");
      }
      palm = {
        snapshotId: palmCapture.featureSnapshot.id,
        parsed: palmFeatureSnapshotSchema.parse(palmCapture.featureSnapshot.derivedFeatures),
      };
    }

    // Consume BEFORE the harness run so a crashed run can't produce free
    // readings; a fail-closed run reverses the charge below — the user must
    // never pay for output they didn't receive.
    await this.credits.consume(params.userId, READING_CREDIT_COST, "reading_consumed");

    const runResult = await this.harness.runReading(snapshot, params.locale, palm?.parsed);
    if (runResult.status !== "succeeded") {
      await this.credits.refundConsumption(params.userId, READING_CREDIT_COST);
    }

    const surfaceDb = {
      "weixin-mp": "weixin_mp",
      web: "web",
      "app-android": "app_android",
      "app-ios": "app_ios",
      "app-harmony": "app_harmony",
    } as const;

    const harnessRun = await this.prisma.harnessRun.create({
      data: {
        kind: "reading",
        contextPayload: { features: snapshot, ...(palm ? { palm: palm.parsed } : {}) } as object,
        constraintConfigVersion: CURRENT_POLICY_VERSION.version,
        attempts: runResult.attempts as unknown as object,
        finalStatus: runResult.status === "succeeded" ? "succeeded" : "fail_closed",
      },
    });

    const reading = await this.prisma.reading.create({
      data: {
        userId: params.userId,
        featureSnapshotId: capture.featureSnapshot.id,
        ...(palm ? { palmSnapshotId: palm.snapshotId } : {}),
        harnessRunId: harnessRun.id,
        ...(runResult.status === "succeeded" ? { output: runResult.output as object } : {}),
        status: runResult.status === "succeeded" ? "succeeded" : "failed_closed",
        platformSurface: surfaceDb[params.platformSurface],
        locale: LOCALE_TO_DB[params.locale],
      },
    });

    if (runResult.status === "succeeded") {
      // Fire-and-forget: a push hiccup must never fail the reading response.
      void this.push.notifyResultReady(params.userId, LOCALE_TO_DB[params.locale], "pages/reading/reading");
    }

    return {
      readingId: reading.id,
      status: runResult.status === "succeeded" ? "succeeded" : "failed_closed",
      output: runResult.status === "succeeded" ? (runResult.output as ReadingOutput) : null,
    };
  }

  async getReading(userId: string, readingId: string): Promise<ReadingResult> {
    const reading = await this.prisma.reading.findFirst({ where: { id: readingId, userId } });
    if (!reading) throw new NotFoundException("Reading not found.");
    return {
      readingId: reading.id,
      status: reading.status === "succeeded" ? "succeeded" : "failed_closed",
      output: reading.status === "succeeded" ? (reading.output as unknown as ReadingOutput) : null,
    };
  }
}
