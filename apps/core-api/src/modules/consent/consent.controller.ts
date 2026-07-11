import { Body, Controller, Delete, Inject, Param, Post, UseGuards } from "@nestjs/common";
import { z } from "zod";
import { requireProviderConfig } from "@mianxiang/config";
import { PrismaService } from "../../common/prisma.service.js";
import { SessionGuard, type AuthenticatedRequest } from "../auth/session.guard.js";
import { Req } from "@nestjs/common";

const grantConsentSchema = z.object({
  purposes: z
    .array(z.enum(["photo_processing", "biometric_landmark_derivation", "ai_narrative_generation"]))
    .min(1),
});

/**
 * Explicit-consent capture per the privacy requirement: a FaceCapture can
 * only reference an unrevoked ConsentRecord (enforced in CapturesService),
 * and revocation triggers the retention job to purge stored photos.
 */
@Controller("consent")
@UseGuards(SessionGuard)
export class ConsentController {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  @Post()
  async grant(@Req() req: AuthenticatedRequest, @Body() body: unknown): Promise<{ consentRecordIds: Record<string, string> }> {
    const { purposes } = grantConsentSchema.parse(body);
    const { CONSENT_POLICY_VERSION } = requireProviderConfig("core", process.env);

    const ids: Record<string, string> = {};
    for (const purpose of purposes) {
      const record = await this.prisma.consentRecord.create({
        data: { userId: req.userId, purpose, policyVersion: CONSENT_POLICY_VERSION },
      });
      ids[purpose] = record.id;
    }
    return { consentRecordIds: ids };
  }

  @Delete(":id")
  async revoke(@Req() req: AuthenticatedRequest, @Param("id") id: string): Promise<{ revoked: boolean }> {
    await this.prisma.consentRecord.updateMany({
      where: { id, userId: req.userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    return { revoked: true };
  }
}
