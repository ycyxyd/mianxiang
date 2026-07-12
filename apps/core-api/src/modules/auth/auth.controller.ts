import { Body, Controller, Headers, Inject, Post } from "@nestjs/common";
import { z } from "zod";
import { PrismaService } from "../../common/prisma.service.js";
import { CreditsService } from "../credits/credits.service.js";
import { JwtService } from "./jwt.service.js";
import { OtpService, type OtpVerifyResult } from "./otp.service.js";
import { WechatAuthService, type WechatLoginResult } from "./wechat-auth.service.js";

const guestSessionRequestSchema = z.object({
  locale: z.enum(["zh-CN", "en", "de"]).default("zh-CN"),
});

const otpRequestSchema = z.object({
  phone: z.string().min(11).max(20),
});

const otpVerifySchema = z.object({
  phone: z.string().min(11).max(20),
  code: z.string().length(6),
});

const wechatLoginSchema = z.object({
  /** Temporary code from uni.login()/wx.login() on the weixin-mp surface. */
  code: z.string().min(1).max(128),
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
    @Inject(OtpService) private readonly otpService: OtpService,
    @Inject(WechatAuthService) private readonly wechatAuthService: WechatAuthService,
  ) {}

  /** WeChat Mini Program login — replaces registration on the weixin-mp surface. */
  @Post("wechat/login")
  async wechatLogin(@Body() body: unknown): Promise<WechatLoginResult> {
    const { code } = wechatLoginSchema.parse(body);
    return this.wechatAuthService.loginWithCode(code);
  }

  @Post("guest")
  async createGuestSession(@Body() body: unknown): Promise<{ token: string; userId: string }> {
    const { locale } = guestSessionRequestSchema.parse(body ?? {});
    const user = await this.prisma.user.create({ data: { locale: LOCALE_TO_DB[locale] } });
    await this.creditsService.grantSignupCredits(user.id);
    return { token: this.jwtService.sign({ userId: user.id }), userId: user.id };
  }

  /** Phone-OTP registration (app surfaces only; weixin-mp uses WeChat login). */
  @Post("otp/request")
  async requestOtp(@Body() body: unknown): Promise<{ cooldownSeconds: number }> {
    const { phone } = otpRequestSchema.parse(body);
    return this.otpService.requestCode(phone);
  }

  @Post("otp/verify")
  async verifyOtp(
    @Body() body: unknown,
    @Headers("authorization") authorization?: string,
  ): Promise<OtpVerifyResult> {
    const { phone, code } = otpVerifySchema.parse(body);

    // An existing guest session (optional Bearer) is upgraded in place so the
    // user's earlier readings and credits survive registration.
    let currentUserId: string | undefined;
    if (authorization?.startsWith("Bearer ")) {
      try {
        currentUserId = this.jwtService.verify(authorization.slice("Bearer ".length)).userId;
      } catch {
        currentUserId = undefined; // expired guest token must not block registration
      }
    }

    return this.otpService.verifyCode(phone, code, currentUserId);
  }
}
