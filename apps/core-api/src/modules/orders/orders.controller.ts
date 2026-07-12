import { Body, Controller, Get, Inject, Param, Post, Query, Req, UseGuards } from "@nestjs/common";
import { z } from "zod";
import { SessionGuard, type AuthenticatedRequest } from "../auth/session.guard.js";
import { CreditsService } from "../credits/credits.service.js";
import { OrdersService, type CreateOrderResult } from "./orders.service.js";
import { CREDIT_SKUS } from "./skus.js";
import { PLATFORM_PAYMENT_MATRIX, type ClientSurface } from "./payment-availability.js";

const createOrderSchema = z.object({
  sku: z.string().min(1),
  provider: z.enum(["wechat_pay", "alipay"]),
  flow: z.enum(["jsapi", "h5", "page"]),
  payerOpenId: z.string().min(1).optional(),
});

const surfaceSchema = z.enum(["weixin-mp", "web", "app-android", "app-ios", "app-harmony"]);

@Controller()
@UseGuards(SessionGuard)
export class OrdersController {
  constructor(
    @Inject(OrdersService) private readonly ordersService: OrdersService,
    @Inject(CreditsService) private readonly creditsService: CreditsService,
  ) {}

  @Post("orders")
  async create(@Req() req: AuthenticatedRequest, @Body() body: unknown): Promise<CreateOrderResult> {
    const fields = createOrderSchema.parse(body);
    return this.ordersService.createOrder({
      userId: req.userId,
      sku: fields.sku,
      provider: fields.provider,
      flow: fields.flow,
      ...(fields.payerOpenId ? { payerOpenId: fields.payerOpenId } : {}),
    });
  }

  @Get("orders/:id")
  async get(@Req() req: AuthenticatedRequest, @Param("id") id: string) {
    return this.ordersService.getOrder(req.userId, id);
  }

  @Get("credits")
  async credits(@Req() req: AuthenticatedRequest): Promise<{ balance: number }> {
    return { balance: await this.creditsService.getBalance(req.userId) };
  }

  /** SKU catalog + the payment channels this surface is allowed to offer. */
  @Get("payments/options")
  paymentOptions(@Query("surface") surfaceRaw: unknown) {
    const surface: ClientSurface = surfaceSchema.parse(surfaceRaw ?? "web");
    return {
      surface,
      channels: PLATFORM_PAYMENT_MATRIX[surface],
      skus: Object.values(CREDIT_SKUS).map(({ sku, credits, amountCents }) => ({ sku, credits, amountCents })),
    };
  }
}
