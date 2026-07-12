import { defineStore } from "pinia";
import { createGuestSession, grantConsent, wechatLogin } from "../api/client";
import { detectLocale } from "../i18n";

/** weixin-mp: exchange a uni.login() code for a WeChat-identity session. */
async function createWechatSession(): Promise<
  { kind: "ok"; data: { token: string; userId: string } } | { kind: "error"; message: string }
> {
  const code = await new Promise<string | null>((resolve) => {
    uni.login({
      provider: "weixin",
      success: (res) => resolve(res.code ?? null),
      fail: () => resolve(null),
    });
  });
  if (!code) return { kind: "error", message: "微信登录失败，请重试。" };

  const result = await wechatLogin(code);
  if (result.kind !== "ok") return { kind: "error", message: result.message };
  return { kind: "ok", data: result.data };
}

interface SessionState {
  token: string | null;
  userId: string | null;
  /** true once the session belongs to a phone-registered account. */
  registered: boolean;
  consentRecordId: string | null;
  lastCaptureId: string | null;
  lastError: string | null;
}

/**
 * Session lifecycle for the guest flow: token + consent are persisted to
 * uni storage so a page refresh doesn't force re-consent. The consent
 * record id is what CapturesController requires — no consent, no upload.
 */
export const useSessionStore = defineStore("session", {
  state: (): SessionState => ({
    token: (uni.getStorageSync("mx-token") as string) || null,
    userId: (uni.getStorageSync("mx-user-id") as string) || null,
    registered: uni.getStorageSync("mx-registered") === "1",
    consentRecordId: (uni.getStorageSync("mx-consent-id") as string) || null,
    lastCaptureId: null,
    lastError: null,
  }),

  actions: {
    async ensureSession(): Promise<boolean> {
      if (this.token) return true;

      // #ifdef MP-WEIXIN
      // The mini program has no guest/registration flow — WeChat identity IS
      // the account (product decision; registration exists on app/web only).
      const wechatResult = await createWechatSession();
      if (wechatResult.kind !== "ok") {
        this.lastError = wechatResult.message;
        return false;
      }
      this.token = wechatResult.data.token;
      this.userId = wechatResult.data.userId;
      this.registered = true;
      uni.setStorageSync("mx-token", this.token);
      uni.setStorageSync("mx-user-id", this.userId);
      uni.setStorageSync("mx-registered", "1");
      return true;
      // #endif

      // #ifndef MP-WEIXIN
      const result = await createGuestSession(detectLocale());
      if (result.kind !== "ok") {
        this.lastError = result.message;
        return false;
      }
      this.token = result.data.token;
      this.userId = result.data.userId;
      uni.setStorageSync("mx-token", this.token);
      uni.setStorageSync("mx-user-id", this.userId);
      return true;
      // #endif
    },

    async ensureConsent(): Promise<boolean> {
      if (this.consentRecordId) return true;
      if (!(await this.ensureSession())) return false;

      const result = await grantConsent(this.token!);
      if (result.kind !== "ok") {
        this.lastError = result.message;
        return false;
      }
      this.consentRecordId = result.data.consentRecordIds["photo_processing"] ?? null;
      if (this.consentRecordId) uni.setStorageSync("mx-consent-id", this.consentRecordId);
      return this.consentRecordId !== null;
    },

    /** Called after successful OTP verification: swaps in the registered
     *  session. Consent is per-user — if registration resolved to a DIFFERENT
     *  account (existing phone), the guest's consent record no longer applies. */
    adoptRegisteredSession(result: { token: string; userId: string }): void {
      const sameUser = this.userId === result.userId;
      this.token = result.token;
      this.userId = result.userId;
      this.registered = true;
      uni.setStorageSync("mx-token", result.token);
      uni.setStorageSync("mx-user-id", result.userId);
      uni.setStorageSync("mx-registered", "1");
      if (!sameUser) {
        this.consentRecordId = null;
        uni.removeStorageSync("mx-consent-id");
      }
    },
  },
});
