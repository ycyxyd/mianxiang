import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { JpushProvider } from "./jpush.provider.js";
import { WeixinSubscribeMessageProvider } from "./weixin-subscribe-message.provider.js";

beforeAll(() => {
  process.env.JPUSH_APP_KEY = "test-app-key";
  process.env.JPUSH_MASTER_SECRET = "test-master-secret";
  process.env.WECHAT_MP_APP_ID = "wx-test";
  process.env.WECHAT_MP_APP_SECRET = "wx-secret";
  process.env.WECHAT_MP_SUBSCRIBE_TEMPLATE_ID = "tmpl-1";
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("JpushProvider", () => {
  it("sends Basic-authenticated REST v3 requests with the registration id", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal("fetch", fetchMock);

    await new JpushProvider().send("reg-123", { title: "报告已生成", body: "点击查看", page: "pages/reading/reading" });

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://api.jpush.cn/v3/push");
    const expectedAuth = `Basic ${Buffer.from("test-app-key:test-master-secret").toString("base64")}`;
    expect((init.headers as Record<string, string>).Authorization).toBe(expectedAuth);
    const body = JSON.parse(init.body as string) as { audience: { registration_id: string[] } };
    expect(body.audience.registration_id).toEqual(["reg-123"]);
  });

  it("throws on a non-2xx gateway response so dead subscriptions get deactivated", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({ ok: false, status: 401, text: () => Promise.resolve("auth failed") }),
    );
    await expect(new JpushProvider().send("reg-123", { title: "t", body: "b" })).rejects.toThrow(/HTTP 401/);
  });
});

describe("WeixinSubscribeMessageProvider", () => {
  function stubTokenThenSend(sendBodies: object[]) {
    let call = 0;
    const fetchMock = vi.fn().mockImplementation((url: string) => {
      if (url.includes("cgi-bin/token")) {
        return Promise.resolve({ json: () => Promise.resolve({ access_token: `tok-${++call}`, expires_in: 7200 }) });
      }
      return Promise.resolve({ json: () => Promise.resolve(sendBodies.shift() ?? { errcode: 0 }) });
    });
    vi.stubGlobal("fetch", fetchMock);
    return fetchMock;
  }

  it("fetches the client_credential token once and reuses it across sends", async () => {
    const fetchMock = stubTokenThenSend([{ errcode: 0 }, { errcode: 0 }]);
    const provider = new WeixinSubscribeMessageProvider();

    await provider.send("openid-1", { title: "t", body: "报告已生成，点击查看" });
    await provider.send("openid-2", { title: "t", body: "b" });

    const tokenCalls = fetchMock.mock.calls.filter(([url]) => String(url).includes("cgi-bin/token"));
    expect(tokenCalls).toHaveLength(1);
  });

  it("truncates the thing field to WeChat's 20-char cap", async () => {
    const fetchMock = stubTokenThenSend([{ errcode: 0 }]);
    await new WeixinSubscribeMessageProvider().send("openid-1", {
      title: "t",
      body: "这是一段远远超过二十个字符长度上限的很长的通知内容文本",
    });

    const sendCall = fetchMock.mock.calls.find(([url]) => String(url).includes("subscribe/send"))!;
    const body = JSON.parse((sendCall[1] as RequestInit).body as string) as { data: { thing1: { value: string } } };
    expect(body.data.thing1.value.length).toBeLessThanOrEqual(20);
  });

  it("throws a typed error on errcode (e.g. 43101 quota exhausted)", async () => {
    stubTokenThenSend([{ errcode: 43101, errmsg: "user refuse to accept the msg" }]);
    await expect(
      new WeixinSubscribeMessageProvider().send("openid-1", { title: "t", body: "b" }),
    ).rejects.toThrow(/43101/);
  });
});
