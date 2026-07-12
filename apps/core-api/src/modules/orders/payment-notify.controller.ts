import { Body, Controller, Headers, HttpCode, HttpException, Inject, Logger, Post } from "@nestjs/common";
import { PaymentChannelRegistry } from "../../providers/payment/payment-channel.registry.js";
import { OrdersService } from "./orders.service.js";

/**
 * Async payment notification webhooks. Deliberately NOT behind SessionGuard —
 * authenticity comes from the provider signature, which each provider's
 * verifyNotification() checks against platform certificates / the Alipay
 * public key and THROWS on failure. An unverified body never reaches
 * OrdersService.
 *
 * Response contracts: WeChat expects HTTP 2xx with {code:"SUCCESS"} (anything
 * else triggers redelivery); Alipay expects the literal text "success".
 */
@Controller("payments")
export class PaymentNotifyController {
  private readonly logger = new Logger(PaymentNotifyController.name);

  constructor(
    @Inject(PaymentChannelRegistry) private readonly channels: PaymentChannelRegistry,
    @Inject(OrdersService) private readonly ordersService: OrdersService,
  ) {}

  @Post("wechat/notify")
  @HttpCode(200)
  async wechatNotify(
    @Headers() headers: Record<string, string>,
    @Body() body: unknown,
  ): Promise<{ code: string; message: string }> {
    try {
      const notification = await this.channels.get("wechat_pay").verifyNotification(headers, body);
      await this.ordersService.applyVerifiedNotification({
        provider: "wechat_pay",
        tradeNo: notification.orderId,
        providerRef: notification.providerRef,
        paidAmountCents: notification.paidAmountCents,
        status: notification.status,
        raw: notification.raw,
      });
      return { code: "SUCCESS", message: "OK" };
    } catch (err) {
      this.logger.warn(`Rejected WeChat Pay notification: ${(err as Error).message}`);
      throw new HttpException({ code: "FAIL", message: "notification rejected" }, 400);
    }
  }

  @Post("alipay/notify")
  @HttpCode(200)
  async alipayNotify(
    @Headers() headers: Record<string, string>,
    @Body() body: unknown,
  ): Promise<string> {
    try {
      const notification = await this.channels.get("alipay").verifyNotification(headers, body);
      await this.ordersService.applyVerifiedNotification({
        provider: "alipay",
        tradeNo: notification.orderId,
        providerRef: notification.providerRef,
        paidAmountCents: notification.paidAmountCents,
        status: notification.status,
        raw: notification.raw,
      });
      return "success";
    } catch (err) {
      this.logger.warn(`Rejected Alipay notification: ${(err as Error).message}`);
      // Any body other than "success" makes Alipay retry, which is what we
      // want for transient failures; a forged signature will keep failing.
      throw new HttpException("fail", 400);
    }
  }
}
