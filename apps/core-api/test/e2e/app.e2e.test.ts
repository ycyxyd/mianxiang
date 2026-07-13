import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { PrismaService } from "../../src/common/prisma.service.js";

/**
 * HTTP-level E2E against the REAL application module: real Nest wiring, real
 * ConfigurationErrorFilter, real Postgres (docker, 127.0.0.1:5434) and real
 * Redis. External gateways (Anthropic/OSS/payments/SMS) are NOT mocked —
 * instead the suite asserts the system's documented fail-closed behavior
 * when those channels are unconfigured, which is itself a core contract.
 *
 * Requires: docker compose up -d postgres redis
 */

let app: INestApplication;
let baseUrl: string;
let prisma: PrismaService;
const createdUserIds: string[] = [];

function randomCnPhone(): string {
  return `139${Math.floor(Math.random() * 1e8).toString().padStart(8, "0")}`;
}

async function api(path: string, init?: RequestInit): Promise<{ status: number; body: any }> {
  const { headers, ...rest } = init ?? {};
  const response = await fetch(`${baseUrl}${path}`, {
    ...rest,
    headers: { "Content-Type": "application/json", ...(headers ?? {}) },
  });
  const body = await response.json().catch(() => null);
  return { status: response.status, body };
}

beforeAll(async () => {
  // Test-process env: core + fake-but-well-formed storage/anthropic config so
  // bootstrap validation passes. Payment/SMS/WeChat/push vars stay UNSET on
  // purpose — their fail-closed 503s are part of what this suite verifies.
  process.env.NODE_ENV = "test";
  process.env.DATABASE_URL = process.env.E2E_DATABASE_URL ?? "postgresql://mianxiang:mianxiang@127.0.0.1:5434/mianxiang";
  process.env.REDIS_URL = process.env.E2E_REDIS_URL ?? "redis://127.0.0.1:6379";
  process.env.JWT_SECRET = "e2e-secret-0123456789abcdef0123456789";
  process.env.VISION_SERVICE_URL = "http://127.0.0.1:8001";
  process.env.ANTHROPIC_API_KEY = "sk-ant-e2e-not-used-by-this-suite";
  process.env.STORAGE_PROVIDER = "oss";
  process.env.ALIYUN_OSS_REGION = "oss-cn-test";
  process.env.ALIYUN_OSS_BUCKET = "e2e-bucket";
  process.env.ALIYUN_OSS_ACCESS_KEY_ID = "e2e-key";
  process.env.ALIYUN_OSS_ACCESS_KEY_SECRET = "e2e-secret";
  delete process.env.WECHAT_PAY_MCH_ID;
  delete process.env.ALIYUN_SMS_ACCESS_KEY_ID;

  const { AppModule } = await import("../../src/app.module.js");
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
  app = moduleRef.createNestApplication();
  await app.init();
  await app.listen(0);
  baseUrl = await app.getUrl().then((u) => u.replace("[::1]", "127.0.0.1"));
  prisma = app.get(PrismaService);
});

afterAll(async () => {
  if (createdUserIds.length > 0) {
    await prisma.creditLedgerEntry.deleteMany({ where: { userId: { in: createdUserIds } } });
    // The configuration_required order test intentionally leaves a pending
    // order behind (the row is created before the channel is constructed).
    await prisma.order.deleteMany({ where: { userId: { in: createdUserIds } } });
    await prisma.pushSubscription.deleteMany({ where: { userId: { in: createdUserIds } } });
    await prisma.consentRecord.deleteMany({ where: { userId: { in: createdUserIds } } });
    await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
  }
  await app?.close();
});

describe("session + credits over real HTTP/DB", () => {
  let token: string;

  it("POST /auth/guest issues a session backed by a real user row with the signup grant", async () => {
    const { status, body } = await api("/auth/guest", { method: "POST", body: JSON.stringify({ locale: "zh-CN" }) });
    expect(status).toBe(201);
    expect(body.token).toBeTruthy();
    token = body.token;
    createdUserIds.push(body.userId);

    const user = await prisma.user.findUnique({ where: { id: body.userId } });
    expect(user).not.toBeNull();
  });

  it("GET /credits reflects the SUM(delta) signup grant", async () => {
    const { status, body } = await api("/credits", { headers: { Authorization: `Bearer ${token}` } });
    expect(status).toBe(200);
    expect(body.balance).toBe(1);
  });

  it("rejects unauthenticated access with 401", async () => {
    const { status } = await api("/credits");
    expect(status).toBe(401);
  });

  it("POST /consent persists real consent records", async () => {
    const { status, body } = await api("/consent", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify({ purposes: ["photo_processing"] }),
    });
    expect(status).toBe(201);
    expect(body.consentRecordIds.photo_processing).toBeTruthy();
  });

  it("POST /readings enforces capture ownership (404, credits untouched)", async () => {
    const { status } = await api("/readings", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        captureId: "00000000-0000-4000-8000-00000000dead",
        locale: "zh-CN",
        platformSurface: "web",
      }),
    });
    expect(status).toBe(404);
    const { body } = await api("/credits", { headers: { Authorization: `Bearer ${token}` } });
    expect(body.balance).toBe(1); // ownership check fires BEFORE consumption
  });
});

describe("fail-closed configuration contract over HTTP", () => {
  let token: string;

  beforeAll(async () => {
    const { body } = await api("/auth/guest", { method: "POST", body: JSON.stringify({}) });
    token = body.token;
    createdUserIds.push(body.userId);
  });

  it("an unconfigured payment channel returns a structured configuration_required (never a fake order)", async () => {
    const { status, body } = await api("/orders", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify({ sku: "credits.single", provider: "wechat_pay", flow: "h5" }),
    });
    expect(status).toBe(503);
    expect(body.error).toBe("configuration_required");
    expect(body.message).toMatch(/WECHAT_PAY_MCH_ID/);
  });

  it("an unconfigured SMS gateway fails the OTP request with precise guidance", async () => {
    const { status, body } = await api("/auth/otp/request", {
      method: "POST",
      body: JSON.stringify({ phone: randomCnPhone() }),
    });
    expect(status).toBe(503);
    expect(body.error).toBe("configuration_required");
    expect(body.message).toMatch(/ALIYUN_SMS_ACCESS_KEY_ID/);
  });

  it("GET /payments/options serves the platform matrix without needing channel credentials", async () => {
    const { status, body } = await api("/payments/options?surface=app-harmony", {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(status).toBe(200);
    expect(body.channels).toEqual([{ provider: "alipay", flow: "h5" }]); // HarmonyOS: Alipay only
    expect(body.skus.length).toBeGreaterThanOrEqual(3);
  });

  it("weixin push subscription without a WeChat identity is a 400, not a silent no-op", async () => {
    const { status } = await api("/push/subscriptions", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify({ channel: "weixin_subscribe_msg", platform: "weixin_mp" }),
    });
    expect(status).toBe(400);
  });
});

describe("consent revocation gate over HTTP (privacy contract)", () => {
  it("grant → revoke → photo upload is refused with 403 before vision/storage", async () => {
    const guest = await api("/auth/guest", { method: "POST", body: JSON.stringify({}) });
    const token = guest.body.token as string;
    createdUserIds.push(guest.body.userId);

    const consent = await api("/consent", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify({ purposes: ["photo_processing"] }),
    });
    const consentId = consent.body.consentRecordIds.photo_processing as string;

    const revoke = await api(`/consent/${consentId}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(revoke.status).toBe(200);
    expect(revoke.body.revoked).toBe(true);

    // Real multipart upload — must be rejected by the consent gate, which
    // fires before the vision service or storage are ever contacted.
    const form = new FormData();
    form.append("file", new Blob([Buffer.from("fake-jpeg")], { type: "image/jpeg" }), "photo.jpg");
    form.append("consentRecordId", consentId);
    form.append("platformSurface", "web");
    form.append("captureSource", "upload");
    form.append("kind", "face");
    const upload = await fetch(`${baseUrl}/captures`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
      body: form,
    });
    expect(upload.status).toBe(403);
    const body = (await upload.json()) as { message?: string };
    expect(body.message).toMatch(/consent/i);
  });

  it("revoking someone ELSE's consent record does not touch it", async () => {
    const userA = await api("/auth/guest", { method: "POST", body: JSON.stringify({}) });
    const userB = await api("/auth/guest", { method: "POST", body: JSON.stringify({}) });
    createdUserIds.push(userA.body.userId, userB.body.userId);

    const consentA = await api("/consent", {
      method: "POST",
      headers: { Authorization: `Bearer ${userA.body.token}` },
      body: JSON.stringify({ purposes: ["photo_processing"] }),
    });
    const consentIdA = consentA.body.consentRecordIds.photo_processing as string;

    // B attempts to revoke A's record — scoped updateMany must be a no-op.
    await api(`/consent/${consentIdA}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${userB.body.token}` },
    });

    const record = await prisma.consentRecord.findUnique({ where: { id: consentIdA } });
    expect(record?.revokedAt).toBeNull();
  });
});
