import { Inject, Injectable, Logger, ServiceUnavailableException, UnauthorizedException } from "@nestjs/common";
import { requireProviderConfig } from "@mianxiang/config";
import { PrismaService } from "../../common/prisma.service.js";
import { CreditsService } from "../credits/credits.service.js";
import { JwtService } from "./jwt.service.js";

interface JsCode2SessionResponse {
  openid?: string;
  unionid?: string;
  session_key?: string;
  errcode?: number;
  errmsg?: string;
}

export interface WechatLoginResult {
  token: string;
  userId: string;
  registered: true;
}

/**
 * WeChat Mini Program login via the real jscode2session endpoint. The client
 * calls uni.login() to obtain a temporary code; this service exchanges it for
 * the user's openid (+ unionid when the app is bound to an open platform
 * account) and upserts the user. WeChat identity counts as "registered" on
 * the weixin-mp surface — the mini program deliberately has no separate
 * phone-registration flow (product decision).
 */
@Injectable()
export class WechatAuthService {
  private readonly logger = new Logger(WechatAuthService.name);

  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(JwtService) private readonly jwtService: JwtService,
    @Inject(CreditsService) private readonly credits: CreditsService,
  ) {}

  async loginWithCode(jsCode: string): Promise<WechatLoginResult> {
    const config = requireProviderConfig("wechat_mp", process.env);

    const url =
      "https://api.weixin.qq.com/sns/jscode2session" +
      `?appid=${encodeURIComponent(config.WECHAT_MP_APP_ID)}` +
      `&secret=${encodeURIComponent(config.WECHAT_MP_APP_SECRET)}` +
      `&js_code=${encodeURIComponent(jsCode)}` +
      "&grant_type=authorization_code";

    let body: JsCode2SessionResponse;
    try {
      const response = await fetch(url);
      body = (await response.json()) as JsCode2SessionResponse;
    } catch (err) {
      throw new ServiceUnavailableException(`WeChat auth endpoint unreachable: ${(err as Error).message}`);
    }

    if (body.errcode || !body.openid) {
      // 40029 = invalid js_code, 45011 = rate limit, 40226 = high-risk user
      this.logger.warn(`jscode2session rejected: ${body.errcode} ${body.errmsg}`);
      throw new UnauthorizedException(`WeChat login failed (${body.errcode ?? "no openid"}): ${body.errmsg ?? ""}`);
    }

    const userId = await this.resolveUser(body.openid, body.unionid);
    return { token: this.jwtService.sign({ userId, registered: true }), userId, registered: true };
  }

  private async resolveUser(openId: string, unionId?: string): Promise<string> {
    const existing = await this.prisma.user.findUnique({ where: { wechatOpenId: openId } });
    if (existing) {
      if (unionId && existing.wechatUnionId !== unionId) {
        await this.prisma.user.update({ where: { id: existing.id }, data: { wechatUnionId: unionId } });
      }
      return existing.id;
    }

    // A unionid can tie this mini-program identity to an app/web account
    // created via the same WeChat open-platform subject.
    if (unionId) {
      const byUnion = await this.prisma.user.findUnique({ where: { wechatUnionId: unionId } });
      if (byUnion) {
        await this.prisma.user.update({ where: { id: byUnion.id }, data: { wechatOpenId: openId } });
        return byUnion.id;
      }
    }

    const created = await this.prisma.user.create({
      data: { wechatOpenId: openId, ...(unionId ? { wechatUnionId: unionId } : {}) },
    });
    await this.credits.grantSignupCredits(created.id);
    return created.id;
  }
}
