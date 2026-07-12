import { Body, Controller, ForbiddenException, Get, Inject, Param, Post, Req, UseGuards } from "@nestjs/common";
import { z } from "zod";
import { SessionGuard, type AuthenticatedRequest } from "../auth/session.guard.js";
import { ReadingsService, type ReadingResult } from "./readings.service.js";

const createReadingSchema = z.object({
  captureId: z.string().uuid(),
  palmCaptureId: z.string().uuid().optional(),
  locale: z.enum(["zh-CN", "en", "de"]),
  platformSurface: z.enum(["weixin-mp", "web", "app-android", "app-ios", "app-harmony"]).default("web"),
});

@Controller("readings")
@UseGuards(SessionGuard)
export class ReadingsController {
  constructor(@Inject(ReadingsService) private readonly readingsService: ReadingsService) {}

  @Post()
  async create(@Req() req: AuthenticatedRequest, @Body() body: unknown): Promise<ReadingResult> {
    const fields = createReadingSchema.parse(body);

    // Premium gating: combined face+palm (手面相合参) readings on app/web
    // surfaces require a registered account. The weixin-mp surface is exempt —
    // WeChat identity stands in for registration there (product decision).
    if (fields.palmCaptureId && fields.platformSurface !== "weixin-mp" && !req.registered) {
      throw new ForbiddenException({
        error: "registration_required",
        message: "手面相合参为注册用户功能，请先完成手机号注册。",
      });
    }

    return this.readingsService.createReading({
      userId: req.userId,
      captureId: fields.captureId,
      ...(fields.palmCaptureId ? { palmCaptureId: fields.palmCaptureId } : {}),
      locale: fields.locale,
      platformSurface: fields.platformSurface,
    });
  }

  @Get(":id")
  async get(@Req() req: AuthenticatedRequest, @Param("id") id: string): Promise<ReadingResult> {
    return this.readingsService.getReading(req.userId, id);
  }
}
