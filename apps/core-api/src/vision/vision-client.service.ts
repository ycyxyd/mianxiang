import { Injectable, ServiceUnavailableException, UnprocessableEntityException } from "@nestjs/common";
import type { LandmarkExtractionResponse, PalmLandmarkExtractionResponse } from "@mianxiang/schema";
import { landmarkExtractionResponseSchema, palmLandmarkExtractionResponseSchema } from "@mianxiang/schema";
import { requireProviderConfig } from "@mianxiang/config";

/**
 * HTTP client for the self-hosted vision-service (apps/vision-service) —
 * the canonical landmark extractor. Uses the global fetch (Node 18+),
 * validates the wire response against the shared zod contract so a
 * vision-service regression is caught at the boundary rather than deep
 * inside the rule engine.
 */
@Injectable()
export class VisionClientService {
  async extractLandmarks(imageBuffer: Buffer, filename: string, contentType: string): Promise<LandmarkExtractionResponse> {
    const body = await this.post("/v1/landmarks", imageBuffer, filename, contentType);
    return landmarkExtractionResponseSchema.parse(body);
  }

  async extractPalmLandmarks(
    imageBuffer: Buffer,
    filename: string,
    contentType: string,
  ): Promise<PalmLandmarkExtractionResponse> {
    const body = await this.post("/v1/palm-landmarks", imageBuffer, filename, contentType);
    return palmLandmarkExtractionResponseSchema.parse(body);
  }

  private async post(path: string, imageBuffer: Buffer, filename: string, contentType: string): Promise<unknown> {
    const { VISION_SERVICE_URL } = requireProviderConfig("core", process.env);

    const form = new FormData();
    form.append("file", new Blob([new Uint8Array(imageBuffer)], { type: contentType }), filename);

    let response: Response;
    try {
      response = await fetch(`${VISION_SERVICE_URL}${path}`, { method: "POST", body: form });
    } catch (err) {
      throw new ServiceUnavailableException(
        `vision-service unreachable at ${VISION_SERVICE_URL}: ${(err as Error).message}`,
      );
    }

    if (response.status === 422) {
      const detail = (await response.json().catch(() => null)) as { detail?: string } | null;
      throw new UnprocessableEntityException(detail?.detail ?? "Uploaded file is not a readable image.");
    }
    if (!response.ok) {
      throw new ServiceUnavailableException(`vision-service returned HTTP ${response.status}`);
    }

    return response.json();
  }
}
