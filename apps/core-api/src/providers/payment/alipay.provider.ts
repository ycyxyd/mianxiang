import { AlipaySdk } from "alipay-sdk";
import { requireProviderConfig } from "@mianxiang/config";
import type {
  CreatePaymentParams,
  PaymentCredentials,
  PaymentNotification,
  PaymentProvider,
} from "./payment-provider.interface.js";

/** Alipay amounts are yuan strings with 2 decimals; orders store cents. */
function centsToYuan(cents: number): string {
  return (cents / 100).toFixed(2);
}

function yuanToCents(yuan: string): number {
  return Math.round(Number.parseFloat(yuan) * 100);
}

/**
 * 支付宝 via the official alipay-sdk (v4, RSA2). Supports the PC page cashier
 * (alipay.trade.page.pay → flow "page") and the mobile WAP cashier
 * (alipay.trade.wap.pay → flow "h5"). This is the only channel available on
 * HarmonyOS Next per the platform payment matrix.
 */
export class AlipayProvider implements PaymentProvider {
  readonly kind = "alipay" as const;
  private readonly client: AlipaySdk;

  constructor() {
    const config = requireProviderConfig("alipay", process.env);
    this.client = new AlipaySdk({
      appId: config.ALIPAY_APP_ID,
      privateKey: config.ALIPAY_PRIVATE_KEY,
      alipayPublicKey: config.ALIPAY_PUBLIC_KEY,
      gateway: config.ALIPAY_GATEWAY,
      signType: "RSA2",
    });
  }

  async createPayment(params: CreatePaymentParams): Promise<PaymentCredentials> {
    if (params.flow !== "page" && params.flow !== "h5") {
      throw new Error(`Alipay does not support flow "${params.flow}" — use page or h5.`);
    }
    const method = params.flow === "page" ? "alipay.trade.page.pay" : "alipay.trade.wap.pay";
    const productCode = params.flow === "page" ? "FAST_INSTANT_TRADE_PAY" : "QUICK_WAP_WAY";

    // pageExecute with GET returns a signed redirect URL to the cashier.
    const cashierUrl = this.client.pageExecute(method, "GET", {
      notify_url: params.notifyUrl,
      bizContent: {
        out_trade_no: params.orderId,
        total_amount: centsToYuan(params.amountCents),
        subject: params.description,
        product_code: productCode,
      },
    });

    return { provider: this.kind, flow: params.flow, payload: { cashier_url: cashierUrl } };
  }

  async verifyNotification(_headers: Record<string, string>, body: unknown): Promise<PaymentNotification> {
    const postData = body as Record<string, string>;
    if (!postData || typeof postData !== "object" || !postData.sign) {
      throw new Error("Alipay notification is missing the sign field — rejecting");
    }

    // checkNotifySignV2 verifies the RSA2 signature against the configured
    // Alipay public key without re-encoding values (v2 semantics per SDK docs).
    const verified = this.client.checkNotifySignV2(postData);
    if (!verified) {
      throw new Error("Alipay notification signature verification FAILED — rejecting");
    }

    const outTradeNo = postData.out_trade_no;
    const tradeNo = postData.trade_no;
    const totalAmount = postData.total_amount;
    if (!outTradeNo || !tradeNo || !totalAmount) {
      throw new Error("Alipay notification is missing out_trade_no/trade_no/total_amount — rejecting");
    }

    const paid = postData.trade_status === "TRADE_SUCCESS" || postData.trade_status === "TRADE_FINISHED";
    return {
      orderId: outTradeNo,
      providerRef: tradeNo,
      paidAmountCents: yuanToCents(totalAmount),
      status: paid ? "paid" : "failed",
      raw: postData,
    };
  }

  async queryStatus(orderId: string): Promise<"paid" | "pending" | "failed"> {
    const result = await this.client.exec("alipay.trade.query", {
      bizContent: { out_trade_no: orderId },
    });
    const status = (result as { tradeStatus?: string }).tradeStatus;
    if (status === "TRADE_SUCCESS" || status === "TRADE_FINISHED") return "paid";
    if (status === "WAIT_BUYER_PAY") return "pending";
    // subCode ACQ.TRADE_NOT_EXIST also lands here: no trade was ever created.
    return "failed";
  }

  async refund(orderId: string, amountCents: number, reason: string): Promise<void> {
    const result = await this.client.exec("alipay.trade.refund", {
      bizContent: {
        out_trade_no: orderId,
        refund_amount: centsToYuan(amountCents),
        refund_reason: reason,
        out_request_no: `refund-${orderId}`,
      },
    });
    const code = (result as { code?: string }).code;
    if (code !== "10000") {
      throw new Error(`Alipay refund failed for order ${orderId}: ${JSON.stringify(result)}`);
    }
  }
}
