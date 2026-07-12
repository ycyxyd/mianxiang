import {
  BadRequestException,
  Body,
  Controller,
  Inject,
  Post,
  Req,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { z } from "zod";
import { SessionGuard, type AuthenticatedRequest } from "../auth/session.guard.js";
import { CapturesService } from "./captures.service.js";

const createCaptureFieldsSchema = z.object({
  consentRecordId: z.string().uuid(),
  platformSurface: z.enum(["weixin-mp", "web", "app-android", "app-ios", "app-harmony"]),
  captureSource: z.enum(["upload", "camera"]).default("upload"),
  kind: z.enum(["face", "palm"]).default("face"),
});

const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

@Controller("captures")
@UseGuards(SessionGuard)
export class CapturesController {
  constructor(@Inject(CapturesService) private readonly capturesService: CapturesService) {}

  @Post()
  @UseInterceptors(FileInterceptor("file", { limits: { fileSize: MAX_UPLOAD_BYTES } }))
  async create(
    @Req() req: AuthenticatedRequest,
    @Body() body: unknown,
    @UploadedFile() file: Express.Multer.File | undefined,
  ): Promise<{ captureId: string; snapshotId: string }> {
    if (!file) throw new BadRequestException("Multipart field 'file' with the photo is required.");
    const fields = createCaptureFieldsSchema.parse(body);

    return this.capturesService.createCapture({
      userId: req.userId,
      consentRecordId: fields.consentRecordId,
      platformSurface: fields.platformSurface,
      captureSource: fields.captureSource,
      kind: fields.kind,
      imageBuffer: file.buffer,
      contentType: file.mimetype,
    });
  }
}
