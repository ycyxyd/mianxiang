import { describe, expect, it, vi } from "vitest";
import { BadRequestException } from "@nestjs/common";
import { PushService } from "./push.service.js";
import type { PrismaService } from "../../common/prisma.service.js";
import type { PushProvider } from "../../providers/push/push-provider.interface.js";

interface SubRow {
  id: string;
  userId: string;
  channel: string;
  token: string;
  platform: string;
  active: boolean;
}

function buildFakes(rows: SubRow[] = [], wechatOpenId: string | null = "openid-1") {
  const subs = new Map(rows.map((r) => [r.id, { ...r }]));
  const prisma = {
    user: { findUnique: vi.fn().mockResolvedValue(wechatOpenId ? { id: "u1", wechatOpenId } : { id: "u1", wechatOpenId: null }) },
    pushSubscription: {
      findFirst: vi.fn().mockImplementation(({ where }: { where: Partial<SubRow> }) => {
        for (const sub of subs.values()) {
          if (sub.userId === where.userId && sub.channel === where.channel && sub.token === where.token) {
            return Promise.resolve(sub);
          }
        }
        return Promise.resolve(null);
      }),
      findMany: vi.fn().mockImplementation(({ where }: { where: { userId: string; active: boolean } }) =>
        Promise.resolve([...subs.values()].filter((s) => s.userId === where.userId && s.active === where.active)),
      ),
      create: vi.fn().mockImplementation(({ data }: { data: Omit<SubRow, "id"> }) => {
        const sub = { id: `sub-${subs.size + 1}`, ...data };
        subs.set(sub.id, sub);
        return Promise.resolve(sub);
      }),
      update: vi.fn().mockImplementation(({ where, data }: { where: { id: string }; data: Partial<SubRow> }) => {
        Object.assign(subs.get(where.id)!, data);
        return Promise.resolve(subs.get(where.id));
      }),
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
    },
  } as unknown as PrismaService;

  const service = new PushService(prisma);
  const sent: Array<{ channel: string; token: string }> = [];
  const failTokens = new Set<string>();
  const fakeProvider = (kind: string): PushProvider => ({
    kind: kind as PushProvider["kind"],
    send: vi.fn().mockImplementation((token: string) => {
      if (failTokens.has(token)) return Promise.reject(new Error("gateway says no"));
      sent.push({ channel: kind, token });
      return Promise.resolve();
    }),
  });
  (service as unknown as { provider: (c: string) => PushProvider }).provider = (channel: string) =>
    fakeProvider(channel === "jpush_device" ? "jpush" : "weixin_subscribe_msg");

  return { service, subs, sent, failTokens };
}

describe("PushService.registerSubscription", () => {
  it("derives the weixin token from the user's stored openid", async () => {
    const { service, subs } = buildFakes();
    const result = await service.registerSubscription({
      userId: "u1",
      channel: "weixin_subscribe_msg",
      platform: "weixin_mp",
    });
    expect(subs.get(result.subscriptionId)?.token).toBe("openid-1");
  });

  it("rejects weixin subscriptions for accounts without a WeChat identity", async () => {
    const { service } = buildFakes([], null);
    await expect(
      service.registerSubscription({ userId: "u1", channel: "weixin_subscribe_msg", platform: "weixin_mp" }),
    ).rejects.toThrow(BadRequestException);
  });

  it("re-registering the same device reactivates instead of duplicating", async () => {
    const { service, subs } = buildFakes([
      { id: "sub-1", userId: "u1", channel: "jpush_device", token: "reg-1", platform: "app_android", active: false },
    ]);
    const result = await service.registerSubscription({
      userId: "u1",
      channel: "jpush_device",
      token: "reg-1",
      platform: "app_android",
    });
    expect(result.subscriptionId).toBe("sub-1");
    expect(subs.size).toBe(1);
    expect(subs.get("sub-1")?.active).toBe(true);
  });
});

describe("PushService.notifyResultReady", () => {
  it("fans out to active subscriptions and consumes one-time weixin grants", async () => {
    const { service, subs, sent } = buildFakes([
      { id: "s1", userId: "u1", channel: "jpush_device", token: "reg-1", platform: "app_android", active: true },
      { id: "s2", userId: "u1", channel: "weixin_subscribe_msg", token: "openid-1", platform: "weixin_mp", active: true },
      { id: "s3", userId: "other", channel: "jpush_device", token: "reg-x", platform: "app_ios", active: true },
    ]);

    await service.notifyResultReady("u1", "zh_CN", "pages/reading/reading");

    expect(sent.map((s) => s.token).sort()).toEqual(["openid-1", "reg-1"]);
    expect(subs.get("s2")?.active).toBe(false); // one-time grant consumed
    expect(subs.get("s1")?.active).toBe(true); // device channel stays active
  });

  it("deactivates a subscription when the gateway rejects it, without throwing", async () => {
    const { service, subs, failTokens } = buildFakes([
      { id: "s1", userId: "u1", channel: "jpush_device", token: "dead-token", platform: "app_android", active: true },
    ]);
    failTokens.add("dead-token");

    await expect(service.notifyResultReady("u1", "en")).resolves.toBeUndefined();
    expect(subs.get("s1")?.active).toBe(false);
  });
});
