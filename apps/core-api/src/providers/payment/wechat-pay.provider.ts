import { readFileSync } from "node:fs";
import WxPay from "wechatpay-node-v3";
import { requireProviderConfig } from "@mianxiang/config";
import type {
  CreatePaymentParams,
  PaymentCredentials,
  PaymentNotification,
  PaymentProvider,
} from "./payment-provider.interface.js";

interface WechatNotifyResource {
  out_trade_no: string;
  transaction_id: string;
  trade_state: string;
  amount: { payer_total?: number; total: number };
}

/**
 * 微信支付 APIv3 via wechatpay-node-v3 (community SDK — WeChat publishes no
 * official Node SDK; this one implements the documented APIv3 signing and
 * platform-certificate verification). Supports JSAPI (小程序/公众号) and H5
 * (mweb) flows per the plan's Phase 2/3 requirements.
 */
export class WechatPayProvider implements PaymentProvider {
  readonly kind = "wechat_pay" as const;
  private readonly client: WxPay;
  private readonly appId: string;
  private readonly mchId: string;
  private readonly apiV3Key: string;

  constructor() {
    const config = requireProviderConfig("wechat_pay", process.env);
    this.appId = config.WECHAT_PAY_APP_ID;
    this.mchId = config.WECHAT_PAY_MCH_ID;
    this.apiV3Key = config.WECHAT_PAY_API_V3_KEY;

    this.client = new WxPay({
      appid: this.appId,
      mchid: this.mchId,
      serial_no: config.WECHAT_PAY_CERT_SERIAL_NO,
      publicKey: Buffer.from(""), // platform certs fetched at runtime via APIv3
      privateKey: readFileSync(config.WECHAT_PAY_PRIVATE_KEY_PATH),
      key: this.apiV3Key,
    });
  }

  async createPayment(params: CreatePaymentParams): Promise<PaymentCredentials> {
    if (params.flow === "jsapi") {
      if (!params.payerOpenId) {
        throw new Error("WeChat JSAPI payment requires the payer's openid");
      }
      const result = await this.client.transactions_jsapi({
        description: params.description,
        out_trade_no: params.orderId,
        notify_url: params.notifyUrl,
        amount: { total: params.amountCents, currency: "CNY" },
        payer: { openid: params.payerOpenId },
      });
      // transactions_jsapi returns the ready-to-use wx.requestPayment params
      const payload = (result as { data?: Record<string, string> }).data ?? (result as unknown as Record<string, string>);
      return { provider: this.kind, flow: "jsapi", payload: payload as Record<string, string> };
    }

    if (params.flow === "h5") {
      const result = await this.client.transactions_h5({
        description: params.description,
        out_trade_no: params.orderId,
        notify_url: params.notifyUrl,
        amount: { total: params.amountCents, currency: "CNY" },
        scene_info: { payer_client_ip: "0.0.0.0", h5_info: { type: "Wap", app_name: "识己" } },
      });
      const data = (result as { data?: { h5_url?: string } }).data ?? (result as { h5_url?: string });
      const h5Url = (data as { h5_url?: string }).h5_url;
      if (!h5Url) throw new Error(`WeChat H5 payment did not return h5_url: ${JSON.stringify(result)}`);
      return { provider: this.kind, flow: "h5", payload: { h5_url: h5Url } };
    }

    throw new Error(`WeChat Pay does not support flow "${params.flow}" — use jsapi or h5.`);
  }

  async verifyNotification(headers: Record<string, string>, body: unknown): Promise<PaymentNotification> {
    const signature = headers["wechatpay-signature"];
    const timestamp = headers["wechatpay-timestamp"];
    const nonce = headers["wechatpay-nonce"];
    const serial = headers["wechatpay-serial"];
    if (!signature || !timestamp || !nonce || !serial) {
      throw new Error("Missing WeChat Pay signature headers — rejecting notification");
    }

    const verified = await this.client.verifySign({
      timestamp,
      nonce,
      body: body as Record<string, unknown>,
      serial,
      signature,
      apiSecret: this.apiV3Key,
    });
    if (!verified) {
      throw new Error("WeChat Pay notification signature verification FAILED — rejecting");
    }

    const encrypted = (body as { resource: { ciphertext: string; associated_data: string; nonce: string } }).resource;
    const resource = this.client.decipher_gcm<WechatNotifyResource>(
      encrypted.ciphertext,
      encrypted.associated_data,
      encrypted.nonce,
      this.apiV3Key,
    );

    return {
      orderId: resource.out_trade_no,
      providerRef: resource.transaction_id,
      paidAmountCents: resource.amount.payer_total ?? resource.amount.total,
      status: resource.trade_state === "SUCCESS" ? "paid" : "failed",
      raw: resource,
    };
  }

  async queryStatus(orderId: string): Promise<"paid" | "pending" | "failed"> {
    const result = await this.client.query({ out_trade_no: orderId });
    const state = (result as { data?: { trade_state?: string } }).data?.trade_state ?? (result as { trade_state?: string }).trade_state;
    if (state === "SUCCESS") return "paid";
    if (state === "NOTPAY" || state === "USERPAYING") return "pending";
    return "failed";
  }

  async refund(orderId: string, amountCents: number, reason: string): Promise<void> {
    await this.client.refunds({
      out_trade_no: orderId,
      out_refund_no: `refund-${orderId}`,
      reason,
      amount: { refund: amountCents, total: amountCents, currency: "CNY" },
    });
  }
}
