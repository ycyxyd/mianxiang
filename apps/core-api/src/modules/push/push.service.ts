import { BadRequestException, Inject, Injectable, Logger } from "@nestjs/common";
import { PrismaService } from "../../common/prisma.service.js";
import { JpushProvider } from "../../providers/push/jpush.provider.js";
import { WeixinSubscribeMessageProvider } from "../../providers/push/weixin-subscribe-message.provider.js";
import type { PushProvider } from "../../providers/push/push-provider.interface.js";

export type PushChannel = "jpush_device" | "weixin_subscribe_msg";

const RESULT_READY_COPY: Record<string, { title: string; body: string }> = {
  zh_CN: { title: "报告已生成", body: "你的洞察报告已生成，点击查看" },
  en: { title: "Report ready", body: "Your insight report is ready — tap to view" },
  de: { title: "Bericht fertig", body: "Dein Bericht ist fertig — tippe zum Ansehen" },
};

@Injectable()
export class PushService {
  private readonly logger = new Logger(PushService.name);
  private readonly providers = new Map<PushChannel, PushProvider>();

  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  /** Lazy per-channel construction, same pattern as payments/SMS: an
   *  unconfigured channel errors precisely at first use, never fakes a send. */
  private provider(channel: PushChannel): PushProvider {
    const cached = this.providers.get(channel);
    if (cached) return cached;
    const provider: PushProvider =
      channel === "jpush_device" ? new JpushProvider() : new WeixinSubscribeMessageProvider();
    this.providers.set(channel, provider);
    return provider;
  }

  async registerSubscription(params: {
    userId: string;
    channel: PushChannel;
    /** JPush registration_id; omitted for weixin (openid comes from login). */
    token?: string;
    platform: "weixin_mp" | "web" | "app_android" | "app_ios" | "app_harmony";
  }): Promise<{ subscriptionId: string }> {
    let token = params.token;
    if (params.channel === "weixin_subscribe_msg") {
      const user = await this.prisma.user.findUnique({ where: { id: params.userId } });
      if (!user?.wechatOpenId) {
        throw new BadRequestException("WeChat subscribe messages require a WeChat-logged-in session.");
      }
      token = user.wechatOpenId;
    }
    if (!token) {
      throw new BadRequestException("A device token is required for this push channel.");
    }

    // One row per (user, channel, token): re-registering reactivates.
    const existing = await this.prisma.pushSubscription.findFirst({
      where: { userId: params.userId, channel: params.channel, token },
    });
    if (existing) {
      if (!existing.active) {
        await this.prisma.pushSubscription.update({ where: { id: existing.id }, data: { active: true } });
      }
      return { subscriptionId: existing.id };
    }

    const created = await this.prisma.pushSubscription.create({
      data: { userId: params.userId, channel: params.channel, token, platform: params.platform, active: true },
    });
    return { subscriptionId: created.id };
  }

  async deactivateSubscription(userId: string, subscriptionId: string): Promise<void> {
    await this.prisma.pushSubscription.updateMany({
      where: { id: subscriptionId, userId },
      data: { active: false },
    });
  }

  /**
   * Fire-and-forget "result ready" fan-out to a user's active subscriptions.
   * Failures never propagate to the caller (a reading must not fail because
   * a push gateway hiccuped); a delivery error deactivates that subscription —
   * for weixin one-time subscribe messages an exhausted quota (43101) is the
   * expected lifecycle end of a subscription anyway.
   */
  async notifyResultReady(userId: string, localeDb: string, page?: string): Promise<void> {
    try {
      const subscriptions = await this.prisma.pushSubscription.findMany({
        where: { userId, active: true },
      });
      const copy = RESULT_READY_COPY[localeDb] ?? RESULT_READY_COPY.zh_CN!;

      for (const subscription of subscriptions) {
        try {
          await this.provider(subscription.channel as PushChannel).send(subscription.token, {
            title: copy.title,
            body: copy.body,
            ...(page ? { page } : {}),
          });
          // One-time subscribe messages consume their single grant on send.
          if (subscription.channel === "weixin_subscribe_msg") {
            await this.prisma.pushSubscription.update({ where: { id: subscription.id }, data: { active: false } });
          }
        } catch (err) {
          this.logger.warn(`Push delivery failed for subscription ${subscription.id}: ${(err as Error).message}`);
          await this.prisma.pushSubscription
            .update({ where: { id: subscription.id }, data: { active: false } })
            .catch(() => undefined);
        }
      }
    } catch (err) {
      this.logger.warn(`Push fan-out skipped: ${(err as Error).message}`);
    }
  }
}
