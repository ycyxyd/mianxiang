export interface PushNotificationContent {
  title: string;
  body: string;
  /** Client route to open (mini-program page path or app deep-link route). */
  page?: string;
}

export interface PushProvider {
  readonly kind: "jpush" | "weixin_subscribe_msg";

  /**
   * Delivers a notification to one device/identity token. `token` is a JPush
   * registration_id for native apps, or the user's WeChat openid for
   * mini-program one-time subscribe messages. MUST throw on gateway-reported
   * failure so callers can deactivate dead subscriptions.
   */
  send(token: string, content: PushNotificationContent): Promise<void>;
}
