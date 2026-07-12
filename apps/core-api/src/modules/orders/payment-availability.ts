import type { PaymentProviderKind } from "../../providers/payment/payment-provider.interface.js";

export type ClientSurface = "weixin-mp" | "web" | "app-android" | "app-ios" | "app-harmony";

/**
 * Which payment channels each client surface may offer, per the plan's
 * platform capability matrix. HarmonyOS Next currently supports only Alipay;
 * inside WeChat (mini program) only WeChat Pay JSAPI is permitted; iOS/Android
 * in-app digital goods move to IAP/Play Billing in Phase 5 — until then the
 * native apps hand off to the H5 cashier flows.
 */
export const PLATFORM_PAYMENT_MATRIX: Record<
  ClientSurface,
  ReadonlyArray<{ provider: PaymentProviderKind; flow: "jsapi" | "h5" | "page" }>
> = {
  "weixin-mp": [{ provider: "wechat_pay", flow: "jsapi" }],
  web: [
    { provider: "alipay", flow: "page" },
    { provider: "wechat_pay", flow: "h5" },
  ],
  "app-android": [
    { provider: "wechat_pay", flow: "h5" },
    { provider: "alipay", flow: "h5" },
  ],
  "app-ios": [
    { provider: "wechat_pay", flow: "h5" },
    { provider: "alipay", flow: "h5" },
  ],
  "app-harmony": [{ provider: "alipay", flow: "h5" }],
};
