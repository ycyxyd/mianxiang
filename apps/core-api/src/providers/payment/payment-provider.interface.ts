export const WECHAT_PAY_PROVIDER_TOKEN = "WECHAT_PAY_PROVIDER_TOKEN";
export const ALIPAY_PROVIDER_TOKEN = "ALIPAY_PROVIDER_TOKEN";

export type PaymentProviderKind = "wechat_pay" | "alipay";

export interface CreatePaymentParams {
  orderId: string;
  amountCents: number;
  description: string;
  /** WeChat JSAPI requires the payer's openid; H5/Alipay flows don't. */
  payerOpenId?: string;
  /** Which client flow to produce credentials for. */
  flow: "jsapi" | "h5" | "page";
  notifyUrl: string;
}

/** Provider-specific payload the client needs to invoke the cashier:
 *  WeChat JSAPI → the wx.requestPayment parameter set;
 *  WeChat H5 → an mweb redirect URL;
 *  Alipay page/wap → a form/redirect URL. */
export interface PaymentCredentials {
  provider: PaymentProviderKind;
  flow: CreatePaymentParams["flow"];
  payload: Record<string, string>;
}

export interface PaymentNotification {
  orderId: string;
  providerRef: string;
  /** Amount the provider says was actually paid — MUST be checked against the order. */
  paidAmountCents: number;
  status: "paid" | "failed";
  raw: unknown;
}

export interface PaymentProvider {
  readonly kind: PaymentProviderKind;

  createPayment(params: CreatePaymentParams): Promise<PaymentCredentials>;

  /**
   * Verifies the authenticity of an async notification (signature check
   * against platform certs / public key) and normalizes it. MUST throw on
   * signature failure — never trust an unverified callback body.
   */
  verifyNotification(headers: Record<string, string>, body: unknown): Promise<PaymentNotification>;

  queryStatus(orderId: string): Promise<"paid" | "pending" | "failed">;

  refund(orderId: string, amountCents: number, reason: string): Promise<void>;
}
