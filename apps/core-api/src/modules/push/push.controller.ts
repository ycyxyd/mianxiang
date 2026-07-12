import { Body, Controller, Delete, Inject, Param, Post, Req, UseGuards } from "@nestjs/common";
import { z } from "zod";
import { SessionGuard, type AuthenticatedRequest } from "../auth/session.guard.js";
import { PushService } from "./push.service.js";

const registerSchema = z.object({
  channel: z.enum(["jpush_device", "weixin_subscribe_msg"]),
  /** JPush registration_id; weixin subscriptions derive the openid server-side. */
  token: z.string().min(1).max(256).optional(),
  platform: z.enum(["weixin_mp", "web", "app_android", "app_ios", "app_harmony"]),
});

@Controller("push")
@UseGuards(SessionGuard)
export class PushController {
  constructor(@Inject(PushService) private readonly pushService: PushService) {}

  @Post("subscriptions")
  async register(@Req() req: AuthenticatedRequest, @Body() body: unknown): Promise<{ subscriptionId: string }> {
    const fields = registerSchema.parse(body);
    return this.pushService.registerSubscription({
      userId: req.userId,
      channel: fields.channel,
      ...(fields.token ? { token: fields.token } : {}),
      platform: fields.platform,
    });
  }

  @Delete("subscriptions/:id")
  async deactivate(@Req() req: AuthenticatedRequest, @Param("id") id: string): Promise<{ ok: true }> {
    await this.pushService.deactivateSubscription(req.userId, id);
    return { ok: true };
  }
}
