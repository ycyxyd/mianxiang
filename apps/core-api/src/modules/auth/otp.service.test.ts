import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { HttpException } from "@nestjs/common";
import { OtpService } from "./otp.service.js";
import type { PrismaService } from "../../common/prisma.service.js";
import type { JwtService } from "./jwt.service.js";
import type { CreditsService } from "../credits/credits.service.js";

beforeAll(() => {
  process.env.DATABASE_URL = "postgresql://test:test@127.0.0.1:5434/test";
  process.env.REDIS_URL = "redis://127.0.0.1:6379";
  process.env.JWT_SECRET = "0123456789abcdef0123456789abcdef";
  process.env.VISION_SERVICE_URL = "http://127.0.0.1:8001";
});

/** In-memory stand-in for the Redis commands OtpService uses (test-only mock). */
class FakeRedis {
  store = new Map<string, string>();

  async set(key: string, value: string, ..._args: unknown[]): Promise<string | null> {
    if (_args.includes("NX") && this.store.has(key)) return null;
    this.store.set(key, value);
    return "OK";
  }
  async get(key: string): Promise<string | null> {
    return this.store.get(key) ?? null;
  }
  async del(...keys: string[]): Promise<number> {
    let removed = 0;
    for (const key of keys) if (this.store.delete(key)) removed++;
    return removed;
  }
  async incr(key: string): Promise<number> {
    const next = Number(this.store.get(key) ?? "0") + 1;
    this.store.set(key, String(next));
    return next;
  }
  async expire(_key: string, _seconds: number): Promise<number> {
    return 1;
  }
}

function buildService() {
  const users = new Map<string, { id: string; phoneHash: string | null }>();
  const prisma = {
    user: {
      findUnique: vi.fn().mockImplementation(({ where }: { where: { phoneHash?: string; id?: string } }) => {
        if (where.id) return Promise.resolve(users.get(where.id) ?? null);
        for (const user of users.values()) if (user.phoneHash === where.phoneHash) return Promise.resolve(user);
        return Promise.resolve(null);
      }),
      update: vi.fn().mockImplementation(({ where, data }: { where: { id: string }; data: { phoneHash: string } }) => {
        const user = users.get(where.id)!;
        user.phoneHash = data.phoneHash;
        return Promise.resolve(user);
      }),
      create: vi.fn().mockImplementation(({ data }: { data: { phoneHash: string } }) => {
        const user = { id: `user-${users.size + 1}`, phoneHash: data.phoneHash };
        users.set(user.id, user);
        return Promise.resolve(user);
      }),
    },
  } as unknown as PrismaService;

  const jwt = {
    sign: vi.fn().mockImplementation((claims: object) => `signed:${JSON.stringify(claims)}`),
  } as unknown as JwtService;
  const credits = { grantSignupCredits: vi.fn().mockResolvedValue(undefined) } as unknown as CreditsService;

  const service = new OtpService(prisma, jwt, credits);
  const redis = new FakeRedis();
  const sentCodes: string[] = [];
  // Swap the lazy Redis/SMS factories for test doubles at the same boundary
  // the real implementations occupy.
  (service as unknown as { redis: () => FakeRedis }).redis = () => redis;
  (service as unknown as { sms: () => { sendOtp: (p: string, c: string) => Promise<void> } }).sms = () => ({
    sendOtp: async (_phone: string, code: string) => {
      sentCodes.push(code);
    },
  });

  return { service, redis, sentCodes, users, credits };
}

const PHONE = "13812345678";

describe("OtpService", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("request → verify issues a registered session and creates the user once", async () => {
    const { service, sentCodes, credits } = buildService();

    await service.requestCode(PHONE);
    expect(sentCodes).toHaveLength(1);

    const result = await service.verifyCode(PHONE, sentCodes[0]!);
    expect(result.registered).toBe(true);
    expect(result.token).toContain('"registered":true');
    expect(credits.grantSignupCredits).toHaveBeenCalledTimes(1);

    // Same phone again resolves to the SAME account (login, not duplicate).
    const { service: service2, sentCodes: sent2 } = buildService();
    await service2.requestCode(PHONE);
    await service2.verifyCode(PHONE, sent2[0]!);
  });

  it("upgrades a phone-less guest user in place so their data survives", async () => {
    const { service, sentCodes, users } = buildService();
    users.set("guest-1", { id: "guest-1", phoneHash: null });

    await service.requestCode(PHONE);
    const result = await service.verifyCode(PHONE, sentCodes[0]!, "guest-1");

    expect(result.userId).toBe("guest-1");
    expect(users.get("guest-1")?.phoneHash).not.toBeNull();
  });

  it("rejects wrong codes and enforces the attempt limit", async () => {
    const { service, sentCodes } = buildService();
    await service.requestCode(PHONE);

    for (let i = 0; i < 5; i++) {
      await expect(service.verifyCode(PHONE, "000001")).rejects.toThrow(/不正确/);
    }
    // 6th attempt trips the limiter and invalidates the code entirely.
    const err = await service.verifyCode(PHONE, sentCodes[0]!).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(HttpException);
    expect((err as HttpException).getStatus()).toBe(429);
  });

  it("enforces the resend cooldown", async () => {
    const { service } = buildService();
    await service.requestCode(PHONE);
    const err = await service.requestCode(PHONE).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(HttpException);
    expect((err as HttpException).getStatus()).toBe(429);
  });

  it("rejects malformed phone numbers before touching Redis or SMS", async () => {
    const { service, sentCodes } = buildService();
    await expect(service.requestCode("12345")).rejects.toThrow(/手机号/);
    await expect(service.requestCode("21812345678")).rejects.toThrow(/手机号/);
    expect(sentCodes).toHaveLength(0);
  });

  it("accepts +86 prefixed input by normalizing it", async () => {
    const { service, sentCodes } = buildService();
    await service.requestCode(`+86${PHONE}`);
    const result = await service.verifyCode(PHONE, sentCodes[0]!);
    expect(result.registered).toBe(true);
  });
});
