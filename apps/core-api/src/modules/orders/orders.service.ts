import { randomBytes } from "node:crypto";
import { BadRequestException, Inject, Injectable, Logger, NotFoundException } from "@nestjs/common";
import { requireProviderConfig } from "@mianxiang/config";
import { PrismaService } from "../../common/prisma.service.js";
import { PaymentChannelRegistry } from "../../providers/payment/payment-channel.registry.js";
import type {
  PaymentCredentials,
  PaymentProviderKind,
} from "../../providers/payment/payment-provider.interface.js";
import { CREDIT_SKUS } from "./skus.js";

const PROVIDER_FLOWS: Record<PaymentProviderKind, ReadonlyArray<"jsapi" | "h5" | "page">> = {
  wechat_pay: ["jsapi", "h5"],
  alipay: ["page", "h5"],
};

const NOTIFY_PATH: Record<PaymentProviderKind, string> = {
  wechat_pay: "/payments/wechat/notify",
  alipay: "/payments/alipay/notify",
};

/** Payer identifiers must never persist in the audit payload. */
const REDACTED_NOTIFY_KEYS = ["payer", "openid", "buyer_id", "buyer_open_id", "buyer_logon_id"];

function redactCallback(raw: unknown): object {
  if (!raw || typeof raw !== "object") return { redacted: true };
  const clone: Record<string, unknown> = { ...(raw as Record<string, unknown>) };
  for (const key of REDACTED_NOTIFY_KEYS) {
    if (key in clone) clone[key] = "[redacted]";
  }
  return clone;
}

export interface CreateOrderResult {
  orderId: string;
  tradeNo: string;
  sku: string;
  amountCents: number;
  credentials: PaymentCredentials;
}

@Injectable()
export class OrdersService {
  private readonly logger = new Logger(OrdersService.name);

  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(PaymentChannelRegistry) private readonly channels: PaymentChannelRegistry,
  ) {}

  async createOrder(params: {
    userId: string;
    sku: string;
    provider: PaymentProviderKind;
    flow: "jsapi" | "h5" | "page";
    payerOpenId?: string;
  }): Promise<CreateOrderResult> {
    const skuDef = CREDIT_SKUS[params.sku];
    if (!skuDef) throw new BadRequestException(`Unknown SKU "${params.sku}"`);
    if (!PROVIDER_FLOWS[params.provider].includes(params.flow)) {
      throw new BadRequestException(
        `Provider ${params.provider} does not support flow "${params.flow}" (supported: ${PROVIDER_FLOWS[params.provider].join(", ")})`,
      );
    }

    // JSAPI requires the payer's openid. The client never needs to know it:
    // WeChat login stored it on the user row, so resolve it server-side.
    let payerOpenId = params.payerOpenId;
    if (params.provider === "wechat_pay" && params.flow === "jsapi" && !payerOpenId) {
      const user = await this.prisma.user.findUnique({ where: { id: params.userId } });
      if (!user?.wechatOpenId) {
        throw new BadRequestException(
          "WeChat JSAPI payment requires a WeChat-logged-in session (no openid on this account).",
        );
      }
      payerOpenId = user.wechatOpenId;
    }

    // WeChat out_trade_no allows max 32 chars — base36 time + 6 random bytes
    // stays well under that and is unique enough under the DB unique index.
    const tradeNo = `mx${Date.now().toString(36)}${randomBytes(6).toString("hex")}`;

    const order = await this.prisma.order.create({
      data: {
        userId: params.userId,
        tradeNo,
        sku: skuDef.sku,
        amount: skuDef.amountCents,
        paymentProvider: params.provider,
      },
    });

    const { PUBLIC_API_BASE_URL } = requireProviderConfig("core", process.env);
    const provider = this.channels.get(params.provider);
    const credentials = await provider.createPayment({
      orderId: tradeNo,
      amountCents: skuDef.amountCents,
      description: skuDef.cashierDescription,
      flow: params.flow,
      notifyUrl: `${PUBLIC_API_BASE_URL}${NOTIFY_PATH[params.provider]}`,
      ...(payerOpenId ? { payerOpenId } : {}),
    });

    return { orderId: order.id, tradeNo, sku: skuDef.sku, amountCents: skuDef.amountCents, credentials };
  }

  /**
   * Applies a signature-verified provider notification idempotently:
   * re-delivered or concurrent callbacks settle to exactly one paid order,
   * one PaymentTransaction, and one purchase ledger entry. The paid amount
   * reported by the provider MUST equal the order amount — a mismatch is
   * treated as a hostile callback and rejected without granting credits.
   */
  async applyVerifiedNotification(params: {
    provider: PaymentProviderKind;
    tradeNo: string;
    providerRef: string;
    paidAmountCents: number;
    status: "paid" | "failed";
    raw: unknown;
  }): Promise<void> {
    const order = await this.prisma.order.findUnique({ where: { tradeNo: params.tradeNo } });
    if (!order) throw new NotFoundException(`No order with trade number ${params.tradeNo}`);
    if (order.status === "paid" || order.status === "refunded") return; // already settled — idempotent ack

    if (params.status !== "paid") {
      await this.prisma.order.update({ where: { id: order.id }, data: { status: "failed" } });
      return;
    }

    if (params.paidAmountCents !== order.amount) {
      this.logger.error(
        `Amount mismatch on ${params.tradeNo}: provider says ${params.paidAmountCents}, order is ${order.amount} — refusing to credit`,
      );
      throw new BadRequestException("Paid amount does not match the order amount");
    }

    const skuDef = CREDIT_SKUS[order.sku];
    if (!skuDef) throw new BadRequestException(`Order ${order.id} references unknown SKU ${order.sku}`);

    try {
      await this.prisma.$transaction([
        this.prisma.order.update({ where: { id: order.id }, data: { status: "paid" } }),
        // PaymentTransaction.orderId is unique — a concurrent duplicate
        // delivery hits P2002 here and the whole transaction rolls back.
        this.prisma.paymentTransaction.create({
          data: {
            orderId: order.id,
            providerRef: params.providerRef,
            status: "paid",
            rawCallbackRedacted: redactCallback(params.raw),
            reconciledAt: new Date(),
          },
        }),
        this.prisma.creditLedgerEntry.create({
          data: { userId: order.userId, delta: skuDef.credits, reason: "purchase", orderId: order.id },
        }),
      ]);
    } catch (err) {
      if ((err as { code?: string }).code === "P2002") return; // concurrent duplicate — already settled
      throw err;
    }
  }

  async getOrder(userId: string, orderId: string) {
    const order = await this.prisma.order.findFirst({
      where: { id: orderId, userId },
      include: { transaction: { select: { providerRef: true, reconciledAt: true } } },
    });
    if (!order) throw new NotFoundException("Order not found.");
    return {
      orderId: order.id,
      tradeNo: order.tradeNo,
      sku: order.sku,
      amountCents: order.amount,
      currency: order.currency,
      provider: order.paymentProvider,
      status: order.status,
      createdAt: order.createdAt,
    };
  }
}
