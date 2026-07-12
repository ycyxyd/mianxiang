import { requireProviderConfig } from "@mianxiang/config";
import type { PushNotificationContent, PushProvider } from "./push-provider.interface.js";

interface AccessTokenResponse {
  access_token?: string;
  expires_in?: number;
  errcode?: number;
  errmsg?: string;
}

interface SubscribeSendResponse {
  errcode?: number;
  errmsg?: string;
}

/**
 * 微信小程序一次性订阅消息 — the ONLY push channel WeChat allows this app
 * category (长期订阅 is restricted to gov/medical/finance/education). Each
 * delivery consumes one user-granted quota from wx.requestSubscribeMessage,
 * so errcode 43101 ("user refused" / quota exhausted) is expected steady-state
 * and reported as a typed error the PushService treats as a dead subscription.
 *
 * The client_credential access token is cached in-process until 5 minutes
 * before expiry (WeChat invalidates older tokens on re-issue, so re-fetching
 * per send would break other callers of the same appid).
 */
export class WeixinSubscribeMessageProvider implements PushProvider {
  readonly kind = "weixin_subscribe_msg" as const;
  private readonly appId: string;
  private readonly appSecret: string;
  private readonly templateId: string;
  private cachedToken: { token: string; expiresAtMs: number } | null = null;

  constructor() {
    const config = requireProviderConfig("weixin_subscribe", process.env);
    this.appId = config.WECHAT_MP_APP_ID;
    this.appSecret = config.WECHAT_MP_APP_SECRET;
    this.templateId = config.WECHAT_MP_SUBSCRIBE_TEMPLATE_ID;
  }

  private async accessToken(): Promise<string> {
    if (this.cachedToken && Date.now() < this.cachedToken.expiresAtMs) {
      return this.cachedToken.token;
    }
    const response = await fetch(
      "https://api.weixin.qq.com/cgi-bin/token" +
        `?grant_type=client_credential&appid=${encodeURIComponent(this.appId)}&secret=${encodeURIComponent(this.appSecret)}`,
    );
    const body = (await response.json()) as AccessTokenResponse;
    if (!body.access_token) {
      throw new Error(`WeChat access_token request failed: ${body.errcode} ${body.errmsg}`);
    }
    this.cachedToken = {
      token: body.access_token,
      expiresAtMs: Date.now() + ((body.expires_in ?? 7200) - 300) * 1000,
    };
    return body.access_token;
  }

  async send(openId: string, content: PushNotificationContent): Promise<void> {
    const token = await this.accessToken();
    const response = await fetch(
      `https://api.weixin.qq.com/cgi-bin/message/subscribe/send?access_token=${encodeURIComponent(token)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          touser: openId,
          template_id: this.templateId,
          ...(content.page ? { page: content.page } : {}),
          miniprogram_state: process.env.NODE_ENV === "production" ? "formal" : "trial",
          lang: "zh_CN",
          // Template field names depend on the approved template; thing1 is
          // the conventional first text slot ("内容"). Value length is capped
          // by WeChat at 20 chars for thing fields.
          data: { thing1: { value: content.body.slice(0, 20) } },
        }),
      },
    );
    const body = (await response.json()) as SubscribeSendResponse;
    if (body.errcode && body.errcode !== 0) {
      throw new Error(`WeChat subscribe message failed: ${body.errcode} ${body.errmsg}`);
    }
  }
}
