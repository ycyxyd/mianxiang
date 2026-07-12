import { Body, Controller, Get, Inject, Param, Post, Req, UseGuards } from "@nestjs/common";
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
});

@Controller("compatibility")
@UseGuards(SessionGuard)
export class CompatibilityController {
  constructor(@Inject(CompatibilityService) private readonly compatibilityService: CompatibilityService) {}

  @Post()
  async create(@Req() req: AuthenticatedRequest, @Body() body: unknown): Promise<CompatibilityResult> {
    const fields = createCompatibilitySchema.parse(body);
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
