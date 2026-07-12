import type { CompatibilityOutput, ReadingOutput } from "@mianxiang/schema";

/**
 * Cross-platform API client built on uni.request/uni.uploadFile so the same
 * code serves H5 today and 小程序/App builds in later phases. Base URL comes
 * from VITE_API_BASE_URL at build time; configuration errors from the
 * backend (503 configuration_required) surface as typed failures the pages
 * can render as the explicit "configuration needed" state.
 */
const BASE_URL = import.meta.env.VITE_API_BASE_URL ?? "http://localhost:3000";

export interface ConfigurationRequired {
  kind: "configuration_required";
  provider: string;
  message: string;
}

export interface ApiFailure {
  kind: "error";
  status: number;
  message: string;
  code?: string;
}

export type ApiResult<T> = { kind: "ok"; data: T } | ConfigurationRequired | ApiFailure;

function parseFailure(status: number, body: unknown): ConfigurationRequired | ApiFailure {
  const parsed = body as { error?: string; provider?: string; message?: string; code?: string } | undefined;
  if (parsed?.error === "configuration_required") {
    return {
      kind: "configuration_required",
      provider: parsed.provider ?? "unknown",
      message: parsed.message ?? "Service configuration incomplete.",
    };
  }
  const message =
    typeof parsed?.message === "string"
      ? parsed.message
      : Array.isArray((parsed as { message?: unknown })?.message)
        ? String((parsed as { message: unknown[] }).message[0])
        : `请求失败（HTTP ${status}）`;
  return { kind: "error", status, message, ...(parsed?.code ? { code: parsed.code } : {}) };
}

function request<T>(options: {
  path: string;
  method: "GET" | "POST" | "DELETE";
  token?: string;
  body?: Record<string, unknown>;
}): Promise<ApiResult<T>> {
  return new Promise((resolve) => {
    uni.request({
      url: `${BASE_URL}${options.path}`,
      method: options.method,
      data: options.body,
      header: options.token ? { Authorization: `Bearer ${options.token}` } : {},
      success: (res) => {
        if (res.statusCode >= 200 && res.statusCode < 300) {
          resolve({ kind: "ok", data: res.data as T });
        } else {
          resolve(parseFailure(res.statusCode, res.data));
        }
      },
      fail: (err) => resolve({ kind: "error", status: 0, message: `网络错误：${err.errMsg}` }),
    });
  });
}

export function createGuestSession(locale: string): Promise<ApiResult<{ token: string; userId: string }>> {
  return request({ path: "/auth/guest", method: "POST", body: { locale } });
}

export function grantConsent(token: string): Promise<ApiResult<{ consentRecordIds: Record<string, string> }>> {
  return request({
    path: "/consent",
    method: "POST",
    token,
    body: { purposes: ["photo_processing", "biometric_landmark_derivation", "ai_narrative_generation"] },
  });
}

export function uploadCapture(params: {
  token: string;
  filePath: string;
  consentRecordId: string;
  platformSurface: string;
  captureSource: "upload" | "camera";
}): Promise<ApiResult<{ captureId: string; snapshotId: string }>> {
  return new Promise((resolve) => {
    uni.uploadFile({
      url: `${BASE_URL}/captures`,
      filePath: params.filePath,
      name: "file",
      header: { Authorization: `Bearer ${params.token}` },
      formData: {
        consentRecordId: params.consentRecordId,
        platformSurface: params.platformSurface,
        captureSource: params.captureSource,
      },
      success: (res) => {
        const body = (() => {
          try {
            return JSON.parse(res.data) as unknown;
          } catch {
            return undefined;
          }
        })();
        if (res.statusCode >= 200 && res.statusCode < 300 && body) {
          resolve({ kind: "ok", data: body as { captureId: string; snapshotId: string } });
        } else {
          resolve(parseFailure(res.statusCode, body));
        }
      },
      fail: (err) => resolve({ kind: "error", status: 0, message: `上传失败：${err.errMsg}` }),
    });
  });
}

export interface ReadingResponse {
  readingId: string;
  status: "succeeded" | "failed_closed";
  output: ReadingOutput | null;
}

export interface CompatibilityResponse {
  reportId: string;
  status: "succeeded" | "failed_closed";
  output: CompatibilityOutput | null;
}

export function createCompatibilityReport(params: {
  token: string;
  captureIdA: string;
  captureIdB: string;
  relationshipMode: "new_acquaintance" | "friend" | "colleague" | "classmate" | "romantic" | "spouse" | "sibling";
  locale: string;
}): Promise<ApiResult<CompatibilityResponse>> {
  return request({
    path: "/compatibility",
    method: "POST",
    token: params.token,
    body: {
      captureIdA: params.captureIdA,
      captureIdB: params.captureIdB,
      relationshipMode: params.relationshipMode,
      locale: params.locale,
    },
  });
}

export function createReading(params: {
  token: string;
  captureId: string;
  locale: string;
  platformSurface: string;
}): Promise<ApiResult<ReadingResponse>> {
  return request({
    path: "/readings",
    method: "POST",
    token: params.token,
    body: { captureId: params.captureId, locale: params.locale, platformSurface: params.platformSurface },
  });
}
