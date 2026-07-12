import { z } from "zod";
import { readingOutputSchema } from "./reading.js";
import { compatibilityOutputSchema, relationshipModeSchema } from "./compatibility.js";

export const supportedLocaleSchema = z.enum(["zh-CN", "en", "de"]);
export type SupportedLocale = z.infer<typeof supportedLocaleSchema>;

export const platformSurfaceSchema = z.enum(["weixin-mp", "web", "app-android", "app-ios", "app-harmony"]);
export type PlatformSurface = z.infer<typeof platformSurfaceSchema>;

export const createCaptureRequestSchema = z.object({
  locale: supportedLocaleSchema,
  platformSurface: platformSurfaceSchema,
  consentRecordId: z.string().uuid(),
});
export type CreateCaptureRequest = z.infer<typeof createCaptureRequestSchema>;

export const createCaptureResponseSchema = z.object({
  captureId: z.string().uuid(),
  uploadUrl: z.string().url(),
  storageObjectKey: z.string(),
});
export type CreateCaptureResponse = z.infer<typeof createCaptureResponseSchema>;

export const createReadingRequestSchema = z.object({
  captureId: z.string().uuid(),
  locale: supportedLocaleSchema,
});
export type CreateReadingRequest = z.infer<typeof createReadingRequestSchema>;

export const readingStatusSchema = z.enum(["pending", "succeeded", "failed_closed"]);

export const readingResponseSchema = z.object({
  readingId: z.string().uuid(),
  status: readingStatusSchema,
  output: readingOutputSchema.nullable(),
});
export type ReadingResponse = z.infer<typeof readingResponseSchema>;

export const createCompatibilityRequestSchema = z.object({
  captureIdA: z.string().uuid(),
  captureIdB: z.string().uuid(),
  relationshipMode: relationshipModeSchema,
  locale: supportedLocaleSchema,
});
export type CreateCompatibilityRequest = z.infer<typeof createCompatibilityRequestSchema>;

export const compatibilityResponseSchema = z.object({
  reportId: z.string().uuid(),
  status: readingStatusSchema,
  output: compatibilityOutputSchema.nullable(),
});
export type CompatibilityResponse = z.infer<typeof compatibilityResponseSchema>;

export const configurationErrorResponseSchema = z.object({
  error: z.literal("configuration_required"),
  provider: z.string(),
  message: z.string(),
});
export type ConfigurationErrorResponse = z.infer<typeof configurationErrorResponseSchema>;
