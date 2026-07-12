import { Body, Controller, ForbiddenException, Get, Inject, Param, Post, Req, UseGuards } from "@nestjs/common";
import { z } from "zod";
import { relationshipModeSchema } from "@mianxiang/schema";
import { SessionGuard, type AuthenticatedRequest } from "../auth/session.guard.js";
import { CompatibilityService, type CompatibilityResult } from "./compatibility.service.js";

const createCompatibilitySchema = z.object({
  captureIdA: z.string().uuid(),
  captureIdB: z.string().uuid(),
  palmCaptureIdA: z.string().uuid().optional(),
  palmCaptureIdB: z.string().uuid().optional(),
  relationshipMode: relationshipModeSchema,
  locale: z.enum(["zh-CN", "en", "de"]),
  platformSurface: z.enum(["weixin-mp", "web", "app-android", "app-ios", "app-harmony"]).default("web"),
});

@Controller("compatibility")
@UseGuards(SessionGuard)
export class CompatibilityController {
  constructor(@Inject(CompatibilityService) private readonly compatibilityService: CompatibilityService) {}

  @Post()
  async create(@Req() req: AuthenticatedRequest, @Body() body: unknown): Promise<CompatibilityResult> {
    const fields = createCompatibilitySchema.parse(body);

    // Premium gating mirrors readings: palm-enhanced matching on app/web
    // surfaces requires a registered account; weixin-mp is exempt.
    if (fields.palmCaptureIdA && fields.platformSurface !== "weixin-mp" && !req.registered) {
      throw new ForbiddenException({
        error: "registration_required",
        message: "手面相结合匹配为注册用户功能，请先完成手机号注册。",
      });
    }

    return this.compatibilityService.createReport({
      userId: req.userId,
      captureIdA: fields.captureIdA,
      captureIdB: fields.captureIdB,
      ...(fields.palmCaptureIdA ? { palmCaptureIdA: fields.palmCaptureIdA } : {}),
      ...(fields.palmCaptureIdB ? { palmCaptureIdB: fields.palmCaptureIdB } : {}),
      relationshipMode: fields.relationshipMode,
      locale: fields.locale,
    });
  }

  @Get(":id")
  async get(@Req() req: AuthenticatedRequest, @Param("id") id: string): Promise<CompatibilityResult> {
    return this.compatibilityService.getReport(req.userId, id);
  }
}
