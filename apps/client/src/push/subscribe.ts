import { registerPushSubscription } from "../api/client";

/**
 * weixin-mp only: ask the user for a one-time subscribe-message grant right
 * before an analysis starts (WeChat requires the prompt to follow a user
 * gesture), and register the subscription server-side when accepted.
 *
 * The template id is a build-time value (VITE_WECHAT_SUBSCRIBE_TEMPLATE_ID)
 * because wx.requestSubscribeMessage needs it client-side. When unset, the
 * prompt is simply skipped — pushes are unconfigured, nothing is faked.
 * No-op on every other surface.
 */
export function requestResultReadySubscription(token: string): void {
  // #ifdef MP-WEIXIN
  const templateId = import.meta.env.VITE_WECHAT_SUBSCRIBE_TEMPLATE_ID as string | undefined;
  if (!templateId) {
    console.warn("[push] VITE_WECHAT_SUBSCRIBE_TEMPLATE_ID unset — subscribe-message prompt skipped");
    return;
  }
  uni.requestSubscribeMessage({
    tmplIds: [templateId],
    success: (res) => {
      if ((res as Record<string, string>)[templateId] === "accept") {
        void registerPushSubscription({ token, channel: "weixin_subscribe_msg", platform: "weixin_mp" });
      }
    },
    fail: () => {
      // User setting "always deny" or template misconfiguration — never blocks the analysis.
    },
  });
  // #endif
}
