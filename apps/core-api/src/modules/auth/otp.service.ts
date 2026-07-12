import { createHash, createHmac, randomInt, timingSafeEqual } from "node:crypto";
import { BadRequestException, HttpException, Inject, Injectable, Logger } from "@nestjs/common";
import { Redis } from "ioredis";
import { requireProviderConfig } from "@mianxiang/config";
import { PrismaService } from "../../common/prisma.service.js";
import { AliyunSmsProvider } from "../../providers/sms/aliyun-sms.provider.js";
import type { SmsProvider } from "../../providers/sms/sms-provider.interface.js";
import { CreditsService } from "../credits/credits.service.js";
import { JwtService } from "./jwt.service.js";

const CODE_TTL_SECONDS = 300;
const RESEND_COOLDOWN_SECONDS = 60;
const MAX_SENDS_PER_HOUR = 5;
const MAX_VERIFY_ATTEMPTS = 5;

/** Mainland-China mobile numbers (the SMS channel is Aliyun-CN). */
const CN_PHONE_PATTERN = /^1[3-9]\d{9}$/;

export interface OtpVerifyResult {
  token: string;
  userId: string;
  registered: true;
}

/**
 * Phone-OTP registration for the app surfaces (Android/iOS/HarmonyOS/Web).
 * The weixin-mp surface never uses this — WeChat login (Phase 3) attaches
 * identity there. Codes live only as SHA-256 digests in Redis with a 5-minute
 * TTL; the phone number itself is never persisted, only an HMAC (User.phoneHash),
 * matching the data-minimization stance of the consent/retention design.
 */
@Injectable()
export class OtpService {
  private readonly logger = new Logger(OtpService.name);
  private redisClient: Redis | null = null;
  private smsProvider: SmsProvider | null = null;

  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(JwtService) private readonly jwtService: JwtService,
    @Inject(CreditsService) private readonly credits: CreditsService,
  ) {}

  private redis(): Redis {
    if (!this.redisClient) {
      const { REDIS_URL } = requireProviderConfig("core", process.env);
      this.redisClient = new Redis(REDIS_URL, { maxRetriesPerRequest: 2 });
    }
    return this.redisClient;
  }

  /** Lazy like the payment channels: an unconfigured SMS gateway surfaces a
   *  precise ConfigurationRequiredError at first use, never a faked send. */
  private sms(): SmsProvider {
    if (!this.smsProvider) {
      this.smsProvider = new AliyunSmsProvider();
    }
    return this.smsProvider;
  }

  private normalizePhone(raw: string): string {
    const digits = raw.replace(/[\s-]/g, "").replace(/^\+86/, "");
    if (!CN_PHONE_PATTERN.test(digits)) {
      throw new BadRequestException("请输入有效的中国大陆手机号。");
    }
    return digits;
  }

  private phoneHash(phone: string): string {
    const { JWT_SECRET } = requireProviderConfig("core", process.env);
    return createHmac("sha256", JWT_SECRET).update(`phone:${phone}`).digest("hex");
  }

  async requestCode(rawPhone: string): Promise<{ cooldownSeconds: number }> {
    const phone = this.normalizePhone(rawPhone);
    const redis = this.redis();

    const cooldownKey = `otp:cooldown:${phone}`;
    const claimed = await redis.set(cooldownKey, "1", "EX", RESEND_COOLDOWN_SECONDS, "NX");
    if (claimed !== "OK") {
      throw new HttpException({ error: "otp_cooldown", message: "验证码发送过于频繁，请稍后再试。" }, 429);
    }

    const hourlyKey = `otp:hourly:${phone}`;
    const hourlyCount = await redis.incr(hourlyKey);
    if (hourlyCount === 1) await redis.expire(hourlyKey, 3600);
    if (hourlyCount > MAX_SENDS_PER_HOUR) {
      throw new HttpException({ error: "otp_rate_limited", message: "本小时验证码次数已用完，请一小时后再试。" }, 429);
    }

    const code = randomInt(0, 1_000_000).toString().padStart(6, "0");
    const codeDigest = createHash("sha256").update(code).digest("hex");
    await redis.set(`otp:code:${phone}`, codeDigest, "EX", CODE_TTL_SECONDS);
    await redis.del(`otp:attempts:${phone}`);

    // Send AFTER the state is stored — if delivery throws, the user simply
    // retries after the cooldown; there is never a valid-but-unsent window.
    await this.sms().sendOtp(phone, code);
    this.logger.log(`OTP sent to ${phone.slice(0, 3)}****${phone.slice(-2)}`);

    return { cooldownSeconds: RESEND_COOLDOWN_SECONDS };
  }

  async verifyCode(rawPhone: string, code: string, currentUserId?: string): Promise<OtpVerifyResult> {
    const phone = this.normalizePhone(rawPhone);
    if (!/^\d{6}$/.test(code)) {
      throw new BadRequestException("验证码格式不正确。");
    }
    const redis = this.redis();

    const attemptsKey = `otp:attempts:${phone}`;
    const attempts = await redis.incr(attemptsKey);
    if (attempts === 1) await redis.expire(attemptsKey, CODE_TTL_SECONDS);
    if (attempts > MAX_VERIFY_ATTEMPTS) {
      await redis.del(`otp:code:${phone}`);
      throw new HttpException({ error: "otp_attempts_exhausted", message: "尝试次数过多，请重新获取验证码。" }, 429);
    }

    const storedDigest = await redis.get(`otp:code:${phone}`);
    if (!storedDigest) {
      throw new BadRequestException("验证码已过期或未发送，请重新获取。");
    }

    const submitted = createHash("sha256").update(code).digest();
    const stored = Buffer.from(storedDigest, "hex");
    if (submitted.length !== stored.length || !timingSafeEqual(submitted, stored)) {
      throw new BadRequestException("验证码不正确。");
    }
    await redis.del(`otp:code:${phone}`, attemptsKey);

    const phoneHash = this.phoneHash(phone);
    const userId = await this.resolveUser(phoneHash, currentUserId);

    return { token: this.jwtService.sign({ userId, registered: true }), userId, registered: true };
  }

  /**
   * Account resolution order: (1) a user already registered with this phone
   * logs back into that account; (2) otherwise a phone-less guest session is
   * upgraded in place so its readings/credits survive registration;
   * (3) otherwise a fresh registered user is created (with the signup grant).
   */
  private async resolveUser(phoneHash: string, currentUserId?: string): Promise<string> {
    const existing = await this.prisma.user.findUnique({ where: { phoneHash } });
    if (existing) return existing.id;

    if (currentUserId) {
      const current = await this.prisma.user.findUnique({ where: { id: currentUserId } });
      if (current && current.phoneHash === null) {
        await this.prisma.user.update({ where: { id: currentUserId }, data: { phoneHash } });
        return currentUserId;
      }
    }

    const created = await this.prisma.user.create({ data: { phoneHash } });
    await this.credits.grantSignupCredits(created.id);
    return created.id;
  }
}
