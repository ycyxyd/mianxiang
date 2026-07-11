import { defineStore } from "pinia";
import { createGuestSession, grantConsent } from "../api/client";
import { detectLocale } from "../i18n";

interface SessionState {
  token: string | null;
  userId: string | null;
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
    consentRecordId: (uni.getStorageSync("mx-consent-id") as string) || null,
    lastCaptureId: null,
    lastError: null,
  }),

  actions: {
    async ensureSession(): Promise<boolean> {
      if (this.token) return true;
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
  },
});
