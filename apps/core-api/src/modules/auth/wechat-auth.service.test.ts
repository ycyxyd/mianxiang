import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { UnauthorizedException } from "@nestjs/common";
import { WechatAuthService } from "./wechat-auth.service.js";
import type { PrismaService } from "../../common/prisma.service.js";
import type { JwtService } from "./jwt.service.js";
import type { CreditsService } from "../credits/credits.service.js";

beforeAll(() => {
  process.env.WECHAT_MP_APP_ID = "wx-test-appid";
  process.env.WECHAT_MP_APP_SECRET = "test-secret";
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function stubWechatResponse(body: object) {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue({ json: () => Promise.resolve(body) }),
  );
}

function buildService() {
  const users = new Map<string, { id: string; wechatOpenId: string | null; wechatUnionId: string | null }>();
  const prisma = {
    user: {
      findUnique: vi.fn().mockImplementation(({ where }: { where: Record<string, string> }) => {
        for (const user of users.values()) {
          if (where.wechatOpenId && user.wechatOpenId === where.wechatOpenId) return Promise.resolve(user);
          if (where.wechatUnionId && user.wechatUnionId === where.wechatUnionId) return Promise.resolve(user);
          if (where.id && user.id === where.id) return Promise.resolve(user);
        }
        return Promise.resolve(null);
      }),
      update: vi.fn().mockImplementation(({ where, data }: { where: { id: string }; data: Record<string, string> }) => {
        const user = users.get(where.id)!;
        Object.assign(user, data);
        return Promise.resolve(user);
      }),
      create: vi.fn().mockImplementation(({ data }: { data: Record<string, string> }) => {
        const user = { id: `user-${users.size + 1}`, wechatOpenId: null, wechatUnionId: null, ...data };
        users.set(user.id, user);
        return Promise.resolve(user);
      }),
    },
  } as unknown as PrismaService;

  const jwt = { sign: vi.fn().mockReturnValue("signed-token") } as unknown as JwtService;
  const credits = { grantSignupCredits: vi.fn().mockResolvedValue(undefined) } as unknown as CreditsService;

  return { service: new WechatAuthService(prisma, jwt, credits), users, credits, jwt };
}

describe("WechatAuthService.loginWithCode", () => {
  it("creates a user (with signup grant) for a first-time openid", async () => {
    stubWechatResponse({ openid: "openid-1", session_key: "sk" });
    const { service, users, credits } = buildService();

    const result = await service.loginWithCode("js-code");

    expect(result.registered).toBe(true);
    expect(users.size).toBe(1);
    expect([...users.values()][0]?.wechatOpenId).toBe("openid-1");
    expect(credits.grantSignupCredits).toHaveBeenCalledTimes(1);
  });

  it("logs an existing openid back into the same account without a second grant", async () => {
    stubWechatResponse({ openid: "openid-1" });
    const { service, users, credits } = buildService();
    users.set("u1", { id: "u1", wechatOpenId: "openid-1", wechatUnionId: null });

    const result = await service.loginWithCode("js-code");

    expect(result.userId).toBe("u1");
    expect(users.size).toBe(1);
    expect(credits.grantSignupCredits).not.toHaveBeenCalled();
  });

  it("links via unionid to an account created on another surface", async () => {
    stubWechatResponse({ openid: "openid-mp", unionid: "union-1" });
    const { service, users } = buildService();
    users.set("u-app", { id: "u-app", wechatOpenId: null, wechatUnionId: "union-1" });

    const result = await service.loginWithCode("js-code");

    expect(result.userId).toBe("u-app");
    expect(users.get("u-app")?.wechatOpenId).toBe("openid-mp");
  });

  it("rejects an invalid js_code instead of creating a session", async () => {
    stubWechatResponse({ errcode: 40029, errmsg: "invalid code" });
    const { service, users } = buildService();

    await expect(service.loginWithCode("bad-code")).rejects.toThrow(UnauthorizedException);
    expect(users.size).toBe(0);
  });
});
