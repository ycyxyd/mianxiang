import { BadRequestException, Inject, Injectable, NotFoundException } from "@nestjs/common";
import type { CompatibilityOutput, PalmFeatureSnapshot, RelationshipMode, SupportedLocale } from "@mianxiang/schema";
import { CURRENT_POLICY_VERSION, featureSnapshotSchema, palmFeatureSnapshotSchema } from "@mianxiang/schema";
import { PrismaService } from "../../common/prisma.service.js";
import { HarnessPipeline } from "../../harness/harness.pipeline.js";
import { CreditsService } from "../credits/credits.service.js";
import { COMPATIBILITY_CREDIT_COST } from "../orders/skus.js";
import { PushService } from "../push/push.service.js";

const LOCALE_TO_DB = { "zh-CN": "zh_CN", en: "en", de: "de" } as const;

export interface CompatibilityResult {
  reportId: string;
  status: "succeeded" | "failed_closed";
  output: CompatibilityOutput | null;
}

/**
 * Two-person compatibility flow: loads BOTH captures' validated feature
 * snapshots (each capture must belong to the requesting user — analyzing a
 * stranger's stored photo is not a thing this API allows), runs the
 * compatibility harness (五行相生相克 + 三停互补 signals → constrained LLM
 * narrative), and persists the audit trail with the same fail-closed
 * semantics as single-person readings.
 */
@Injectable()
export class CompatibilityService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(HarnessPipeline) private readonly harness: HarnessPipeline,
    @Inject(CreditsService) private readonly credits: CreditsService,
    @Inject(PushService) private readonly push: PushService,
  ) {}

  async createReport(params: {
    userId: string;
    captureIdA: string;
    captureIdB: string;
    /** Optional palm captures enabling the wuxing_hand_cycle dimension —
     *  provide BOTH or NEITHER; a one-sided hand comparison is meaningless. */
    palmCaptureIdA?: string;
    palmCaptureIdB?: string;
    relationshipMode: RelationshipMode;
    locale: SupportedLocale;
  }): Promise<CompatibilityResult> {
    if (params.captureIdA === params.captureIdB) {
      throw new NotFoundException("Two different captures are required for a compatibility report.");
    }
    if (Boolean(params.palmCaptureIdA) !== Boolean(params.palmCaptureIdB)) {
      throw new BadRequestException("Palm captures must be provided for both people or for neither.");
    }

    const captures = await this.prisma.faceCapture.findMany({
      where: { id: { in: [params.captureIdA, params.captureIdB] }, userId: params.userId, kind: "face", deletedAt: null },
      include: { featureSnapshot: true },
    });

    const captureA = captures.find((c) => c.id === params.captureIdA);
    const captureB = captures.find((c) => c.id === params.captureIdB);
    if (!captureA?.featureSnapshot || !captureB?.featureSnapshot) {
      throw new NotFoundException("One or both captures not found (or their data has been deleted).");
    }

    const snapshotA = featureSnapshotSchema.parse(captureA.featureSnapshot.derivedFeatures);
    const snapshotB = featureSnapshotSchema.parse(captureB.featureSnapshot.derivedFeatures);

    let palms:
      | { palmA: PalmFeatureSnapshot; palmB: PalmFeatureSnapshot; snapshotIdA: string; snapshotIdB: string }
      | undefined;
    if (params.palmCaptureIdA && params.palmCaptureIdB) {
      if (params.palmCaptureIdA === params.palmCaptureIdB) {
        throw new BadRequestException("Two different palm captures are required.");
      }
      const palmCaptures = await this.prisma.faceCapture.findMany({
        where: {
          id: { in: [params.palmCaptureIdA, params.palmCaptureIdB] },
          userId: params.userId,
          kind: "palm",
          deletedAt: null,
        },
        include: { featureSnapshot: true },
      });
      const palmCaptureA = palmCaptures.find((c) => c.id === params.palmCaptureIdA);
      const palmCaptureB = palmCaptures.find((c) => c.id === params.palmCaptureIdB);
      if (!palmCaptureA?.featureSnapshot || !palmCaptureB?.featureSnapshot) {
        throw new NotFoundException("One or both palm captures not found (or their data has been deleted).");
      }
      palms = {
        palmA: palmFeatureSnapshotSchema.parse(palmCaptureA.featureSnapshot.derivedFeatures),
        palmB: palmFeatureSnapshotSchema.parse(palmCaptureB.featureSnapshot.derivedFeatures),
        snapshotIdA: palmCaptureA.featureSnapshot.id,
        snapshotIdB: palmCaptureB.featureSnapshot.id,
      };
    }

    // Same charge-then-reverse pattern as readings: consume before the run,
    // reverse on fail-closed so nobody pays for a withheld result.
    await this.credits.consume(params.userId, COMPATIBILITY_CREDIT_COST, "compatibility_consumed");

    const runResult = await this.harness.runCompatibility(
      snapshotA,
      snapshotB,
      params.relationshipMode,
      params.locale,
      palms ? { palmA: palms.palmA, palmB: palms.palmB } : undefined,
    );
    if (runResult.status !== "succeeded") {
      await this.credits.refundConsumption(params.userId, COMPATIBILITY_CREDIT_COST);
    }

    const harnessRun = await this.prisma.harnessRun.create({
      data: {
        kind: "compatibility",
        contextPayload: {
          personA: snapshotA,
          personB: snapshotB,
          ...(palms ? { personAPalm: palms.palmA, personBPalm: palms.palmB } : {}),
          relationshipMode: params.relationshipMode,
        } as object,
        constraintConfigVersion: CURRENT_POLICY_VERSION.version,
        attempts: runResult.attempts as unknown as object,
        finalStatus: runResult.status === "succeeded" ? "succeeded" : "fail_closed",
      },
    });

    const report = await this.prisma.compatibilityReport.create({
      data: {
        userId: params.userId,
        personASnapshotId: captureA.featureSnapshot.id,
        personBSnapshotId: captureB.featureSnapshot.id,
        ...(palms ? { personAPalmSnapshotId: palms.snapshotIdA, personBPalmSnapshotId: palms.snapshotIdB } : {}),
        relationshipMode: params.relationshipMode,
        harnessRunId: harnessRun.id,
        ...(runResult.status === "succeeded" ? { output: runResult.output as object } : {}),
        status: runResult.status === "succeeded" ? "succeeded" : "failed_closed",
        locale: LOCALE_TO_DB[params.locale],
      },
    });

    if (runResult.status === "succeeded") {
      // Fire-and-forget, same as readings: push failures never fail the report.
      void this.push.notifyResultReady(params.userId, LOCALE_TO_DB[params.locale], "pages/compatibility/result");
    }

    return {
      reportId: report.id,
      status: runResult.status === "succeeded" ? "succeeded" : "failed_closed",
      output: runResult.status === "succeeded" ? (runResult.output as CompatibilityOutput) : null,
    };
  }

  async getReport(userId: string, reportId: string): Promise<CompatibilityResult> {
    const report = await this.prisma.compatibilityReport.findFirst({ where: { id: reportId, userId } });
    if (!report) throw new NotFoundException("Compatibility report not found.");
    return {
      reportId: report.id,
      status: report.status === "succeeded" ? "succeeded" : "failed_closed",
      output: report.status === "succeeded" ? (report.output as unknown as CompatibilityOutput) : null,
    };
  }
}
