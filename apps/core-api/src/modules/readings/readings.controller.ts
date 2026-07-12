import { Body, Controller, Get, Inject, Param, Post, Req, UseGuards } from "@nestjs/common";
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
