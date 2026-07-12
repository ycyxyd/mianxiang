import { requireProviderConfig } from "@mianxiang/config";
import type { PushNotificationContent, PushProvider } from "./push-provider.interface.js";

const JPUSH_API = "https://api.jpush.cn/v3/push";

/**
 * 极光推送 (JPush) via the documented REST API v3 — JPush aggregates
 * APNs/FCM/华为/小米/OPPO/vivo channels for the native app surfaces.
 * Authentication is HTTP Basic with appKey:masterSecret per the official
 * docs; a non-2xx or error body throws so the caller can react.
 */
export class JpushProvider implements PushProvider {
  readonly kind = "jpush" as const;
  private readonly authorization: string;

  constructor() {
    const config = requireProviderConfig("jpush", process.env);
    this.authorization = `Basic ${Buffer.from(`${config.JPUSH_APP_KEY}:${config.JPUSH_MASTER_SECRET}`).toString("base64")}`;
  }

  async send(registrationId: string, content: PushNotificationContent): Promise<void> {
    const response = await fetch(JPUSH_API, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: this.authorization },
      body: JSON.stringify({
        platform: "all",
        audience: { registration_id: [registrationId] },
        notification: {
          alert: content.body,
          android: { title: content.title, ...(content.page ? { intent: { url: content.page } } : {}) },
          ios: { alert: { title: content.title, body: content.body }, sound: "default" },
        },
        options: { apns_production: process.env.NODE_ENV === "production" },
      }),
    });

    if (!response.ok) {
      const body = await response.text().catch(() => "");
      throw new Error(`JPush delivery failed (HTTP ${response.status}): ${body.slice(0, 300)}`);
    }
  }
}
