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
  // Structured backend errors (registration_required, insufficient_credits,
  // otp_cooldown, …) surface via `code` so pages can route the user.
  const code = parsed?.code ?? parsed?.error;
  return { kind: "error", status, message, ...(code ? { code } : {}) };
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
  /** face photo (default) or palm photo — selects the extraction pipeline. */
  kind?: "face" | "palm";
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
        kind: params.kind ?? "face",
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
  palmCaptureIdA?: string;
  palmCaptureIdB?: string;
  relationshipMode: "new_acquaintance" | "friend" | "colleague" | "classmate" | "romantic" | "spouse" | "sibling";
  locale: string;
  platformSurface: string;
}): Promise<ApiResult<CompatibilityResponse>> {
  return request({
    path: "/compatibility",
    method: "POST",
    token: params.token,
    body: {
      captureIdA: params.captureIdA,
      captureIdB: params.captureIdB,
      ...(params.palmCaptureIdA ? { palmCaptureIdA: params.palmCaptureIdA } : {}),
      ...(params.palmCaptureIdB ? { palmCaptureIdB: params.palmCaptureIdB } : {}),
      relationshipMode: params.relationshipMode,
      locale: params.locale,
      platformSurface: params.platformSurface,
    },
  });
}

export function createReading(params: {
  token: string;
  captureId: string;
  palmCaptureId?: string;
  locale: string;
  platformSurface: string;
}): Promise<ApiResult<ReadingResponse>> {
  return request({
    path: "/readings",
    method: "POST",
    token: params.token,
    body: {
      captureId: params.captureId,
      ...(params.palmCaptureId ? { palmCaptureId: params.palmCaptureId } : {}),
      locale: params.locale,
      platformSurface: params.platformSurface,
    },
  });
}

// ---- Push subscriptions ----

export function registerPushSubscription(params: {
  token: string;
  channel: "jpush_device" | "weixin_subscribe_msg";
  /** JPush registration_id; weixin subscriptions derive the openid server-side. */
  deviceToken?: string;
  platform: "weixin_mp" | "web" | "app_android" | "app_ios" | "app_harmony";
}): Promise<ApiResult<{ subscriptionId: string }>> {
  return request({
    path: "/push/subscriptions",
    method: "POST",
    token: params.token,
    body: {
      channel: params.channel,
      ...(params.deviceToken ? { token: params.deviceToken } : {}),
      platform: params.platform,
    },
  });
}

// ---- WeChat Mini Program login (weixin-mp surface only) ----

export function wechatLogin(code: string): Promise<ApiResult<{ token: string; userId: string; registered: true }>> {
  return request({ path: "/auth/wechat/login", method: "POST", body: { code } });
}

// ---- Registration (phone OTP; app/web surfaces only) ----

export function requestOtp(phone: string): Promise<ApiResult<{ cooldownSeconds: number }>> {
  return request({ path: "/auth/otp/request", method: "POST", body: { phone } });
}

export function verifyOtp(params: {
  phone: string;
  code: string;
  /** Existing guest token — passing it upgrades the guest account in place. */
  guestToken?: string;
}): Promise<ApiResult<{ token: string; userId: string; registered: true }>> {
  return request({
    path: "/auth/otp/verify",
    method: "POST",
    ...(params.guestToken ? { token: params.guestToken } : {}),
    body: { phone: params.phone, code: params.code },
  });
}

// ---- Credits & orders ----

export function getCreditsBalance(token: string): Promise<ApiResult<{ balance: number }>> {
  return request({ path: "/credits", method: "GET", token });
}

export interface PaymentOptions {
  surface: string;
  channels: Array<{ provider: "wechat_pay" | "alipay"; flow: "jsapi" | "h5" | "page" }>;
  skus: Array<{ sku: string; credits: number; amountCents: number }>;
}

export function getPaymentOptions(token: string, surface: string): Promise<ApiResult<PaymentOptions>> {
  return request({ path: `/payments/options?surface=${encodeURIComponent(surface)}`, method: "GET", token });
}

export interface CreateOrderResponse {
  orderId: string;
  tradeNo: string;
  sku: string;
  amountCents: number;
  credentials: { provider: string; flow: string; payload: Record<string, string> };
}

export function createOrder(params: {
  token: string;
  sku: string;
  provider: "wechat_pay" | "alipay";
  flow: "jsapi" | "h5" | "page";
  payerOpenId?: string;
}): Promise<ApiResult<CreateOrderResponse>> {
  return request({
    path: "/orders",
    method: "POST",
    token: params.token,
    body: {
      sku: params.sku,
      provider: params.provider,
      flow: params.flow,
      ...(params.payerOpenId ? { payerOpenId: params.payerOpenId } : {}),
    },
  });
}
