import { Body, Controller, Inject, Post } from "@nestjs/common";
import { z } from "zod";
import { PrismaService } from "../../common/prisma.service.js";
import { CreditsService } from "../credits/credits.service.js";
import { JwtService } from "./jwt.service.js";

const guestSessionRequestSchema = z.object({
  locale: z.enum(["zh-CN", "en", "de"]).default("zh-CN"),
});

const LOCALE_TO_DB = { "zh-CN": "zh_CN", en: "en", de: "de" } as const;

/**
 * Guest-session issuance for the Web (H5) surface in Phase 1/2. WeChat
 * login and phone-OTP binding (Phase 3) attach real identities to the same
 * User row via wechatOpenId/phoneHash — a guest session is a real persisted
 * user, not a mock, so readings/orders created before binding survive it.
 */
@Controller("auth")
export class AuthController {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(JwtService) private readonly jwtService: JwtService,
    @Inject(CreditsService) private readonly creditsService: CreditsService,
  ) {}

  @Post("guest")
  async createGuestSession(@Body() body: unknown): Promise<{ token: string; userId: string }> {
    const { locale } = guestSessionRequestSchema.parse(body ?? {});
    const user = await this.prisma.user.create({ data: { locale: LOCALE_TO_DB[locale] } });
    await this.creditsService.grantSignupCredits(user.id);
    return { token: this.jwtService.sign({ userId: user.id }), userId: user.id };
  }
}
