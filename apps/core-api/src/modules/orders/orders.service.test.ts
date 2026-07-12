import { beforeAll, describe, expect, it, vi } from "vitest";
import { OrdersService } from "./orders.service.js";
import type { PrismaService } from "../../common/prisma.service.js";
import type { PaymentChannelRegistry } from "../../providers/payment/payment-channel.registry.js";

beforeAll(() => {
  process.env.DATABASE_URL = "postgresql://test:test@127.0.0.1:5434/test";
  process.env.REDIS_URL = "redis://127.0.0.1:6379";
  process.env.JWT_SECRET = "0123456789abcdef0123456789abcdef";
  process.env.VISION_SERVICE_URL = "http://127.0.0.1:8001";
  process.env.PUBLIC_API_BASE_URL = "https://api.example.com";
});

const ORDER = {
  id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  userId: "u1",
  tradeNo: "mxTRADE123",
  sku: "credits.bundle5",
  amount: 3990,
  currency: "CNY",
  status: "pending",
};

function buildFakes(orderRow: Record<string, unknown> | null = ORDER) {
  const txOps: unknown[] = [];
  const ledgerCreates: Record<string, unknown>[] = [];
  const prisma = {
    user: {
      findUnique: vi.fn().mockResolvedValue({ id: "u1", wechatOpenId: "openid-from-login" }),
    },
    order: {
      create: vi.fn().mockImplementation((args: { data: Record<string, unknown> }) =>
        Promise.resolve({ id: ORDER.id, ...args.data }),
      ),
      findUnique: vi.fn().mockResolvedValue(orderRow),
      update: vi.fn().mockImplementation((args: unknown) => {
        txOps.push(["order.update", args]);
        return Promise.resolve({});
      }),
    },
    paymentTransaction: {
      create: vi.fn().mockImplementation((args: unknown) => {
        txOps.push(["paymentTransaction.create", args]);
        return Promise.resolve({});
      }),
    },
    creditLedgerEntry: {
      create: vi.fn().mockImplementation((args: { data: Record<string, unknown> }) => {
        txOps.push(["creditLedgerEntry.create", args]);
        ledgerCreates.push(args.data);
        return Promise.resolve({});
      }),
    },
    $transaction: vi.fn().mockImplementation(async (ops: Promise<unknown>[]) => Promise.all(ops)),
  } as unknown as PrismaService;

  const createPayment = vi.fn().mockResolvedValue({
    provider: "wechat_pay",
    flow: "h5",
    payload: { h5_url: "https://wx.example/pay" },
  });
  const channels = { get: vi.fn().mockReturnValue({ createPayment }) } as unknown as PaymentChannelRegistry;

  return { prisma, channels, createPayment, txOps, ledgerCreates };
}

describe("OrdersService.createOrder", () => {
  it("creates the order and passes the short tradeNo (≤32 chars) to the provider", async () => {
    const { prisma, channels, createPayment } = buildFakes();
    const service = new OrdersService(prisma, channels);

    const result = await service.createOrder({ userId: "u1", sku: "credits.bundle5", provider: "wechat_pay", flow: "h5" });

    expect(result.amountCents).toBe(3990);
    expect(result.tradeNo.length).toBeLessThanOrEqual(32);
    expect(result.tradeNo).toMatch(/^mx[a-z0-9]+$/);
    const params = createPayment.mock.calls[0]?.[0] as { orderId: string; notifyUrl: string; amountCents: number };
    expect(params.orderId).toBe(result.tradeNo);
    expect(params.amountCents).toBe(3990);
    expect(params.notifyUrl).toBe("https://api.example.com/payments/wechat/notify");
  });

  it("resolves the payer openid server-side for WeChat JSAPI orders", async () => {
    const { prisma, channels, createPayment } = buildFakes();
    const service = new OrdersService(prisma, channels);

    await service.createOrder({ userId: "u1", sku: "credits.single", provider: "wechat_pay", flow: "jsapi" });

    const params = createPayment.mock.calls[0]?.[0] as { payerOpenId?: string };
    expect(params.payerOpenId).toBe("openid-from-login");
  });

  it("rejects JSAPI orders for accounts without a WeChat identity", async () => {
    const { prisma, channels } = buildFakes();
    (prisma as unknown as { user: { findUnique: ReturnType<typeof vi.fn> } }).user.findUnique.mockResolvedValue({
      id: "u1",
      wechatOpenId: null,
    });
    const service = new OrdersService(prisma, channels);

    await expect(
      service.createOrder({ userId: "u1", sku: "credits.single", provider: "wechat_pay", flow: "jsapi" }),
    ).rejects.toThrow(/WeChat-logged-in/);
  });

  it("rejects unknown SKUs and unsupported provider/flow combinations", async () => {
    const { prisma, channels } = buildFakes();
    const service = new OrdersService(prisma, channels);

    await expect(
      service.createOrder({ userId: "u1", sku: "credits.nope", provider: "alipay", flow: "page" }),
    ).rejects.toThrow(/Unknown SKU/);
    await expect(
      service.createOrder({ userId: "u1", sku: "credits.single", provider: "alipay", flow: "jsapi" }),
    ).rejects.toThrow(/does not support flow/);
  });
});

describe("OrdersService.applyVerifiedNotification", () => {
  const paidNotification = {
    provider: "wechat_pay" as const,
    tradeNo: ORDER.tradeNo,
    providerRef: "wx-txn-1",
    paidAmountCents: 3990,
    status: "paid" as const,
    raw: { out_trade_no: ORDER.tradeNo, payer: { openid: "secret-openid" } },
  };

  it("marks the order paid, records the transaction, and grants the SKU's credits", async () => {
    const { prisma, channels, txOps, ledgerCreates } = buildFakes();
    const service = new OrdersService(prisma, channels);

    await service.applyVerifiedNotification(paidNotification);

    expect(txOps.map(([name]) => name)).toEqual([
      "order.update",
      "paymentTransaction.create",
      "creditLedgerEntry.create",
    ]);
    expect(ledgerCreates[0]).toMatchObject({ userId: "u1", delta: 5, reason: "purchase", orderId: ORDER.id });
  });

  it("redacts payer identifiers from the persisted callback payload", async () => {
    const { prisma, channels, txOps } = buildFakes();
    const service = new OrdersService(prisma, channels);

    await service.applyVerifiedNotification(paidNotification);

    const txnCreate = txOps.find(([name]) => name === "paymentTransaction.create") as [string, { data: { rawCallbackRedacted: Record<string, unknown> } }];
    expect(txnCreate[1].data.rawCallbackRedacted.payer).toBe("[redacted]");
    expect(JSON.stringify(txnCreate[1].data.rawCallbackRedacted)).not.toContain("secret-openid");
  });

  it("is idempotent: an already-paid order acks without touching the ledger again", async () => {
    const { prisma, channels, txOps } = buildFakes({ ...ORDER, status: "paid" });
    const service = new OrdersService(prisma, channels);

    await service.applyVerifiedNotification(paidNotification);

    expect(txOps).toHaveLength(0);
  });

  it("refuses to credit when the paid amount does not match the order", async () => {
    const { prisma, channels, txOps } = buildFakes();
    const service = new OrdersService(prisma, channels);

    await expect(
      service.applyVerifiedNotification({ ...paidNotification, paidAmountCents: 1 }),
    ).rejects.toThrow(/does not match/);
    expect(txOps).toHaveLength(0);
  });

  it("records a failed payment without granting credits", async () => {
    const { prisma, channels, txOps, ledgerCreates } = buildFakes();
    const service = new OrdersService(prisma, channels);

    await service.applyVerifiedNotification({ ...paidNotification, status: "failed" });

    expect(ledgerCreates).toHaveLength(0);
    expect(txOps.map(([name]) => name)).toEqual(["order.update"]);
  });

  it("rejects notifications for unknown trade numbers", async () => {
    const { prisma, channels } = buildFakes(null);
    const service = new OrdersService(prisma, channels);

    await expect(service.applyVerifiedNotification(paidNotification)).rejects.toThrow(/No order/);
  });
});
