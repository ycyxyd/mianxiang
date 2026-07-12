import { HttpException, Inject, Injectable } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { requireProviderConfig } from "@mianxiang/config";
import { PrismaService } from "../../common/prisma.service.js";

export type ConsumeReason = "reading_consumed" | "compatibility_consumed";

/**
 * Auditable credit accounting: a user's balance is always SUM(delta) over
 * their CreditLedgerEntry rows — never a mutable counter — so every grant,
 * purchase, consumption and refund reversal is individually traceable.
 * Consumption runs in a Serializable transaction so two concurrent requests
 * cannot both spend the last credit.
 */
@Injectable()
export class CreditsService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async getBalance(userId: string): Promise<number> {
    const agg = await this.prisma.creditLedgerEntry.aggregate({
      where: { userId },
      _sum: { delta: true },
    });
    return agg._sum.delta ?? 0;
  }

  /** One-time welcome grant, issued when the user row is created. */
  async grantSignupCredits(userId: string): Promise<void> {
    const { SIGNUP_FREE_CREDITS } = requireProviderConfig("core", process.env);
    if (SIGNUP_FREE_CREDITS <= 0) return;
    await this.prisma.creditLedgerEntry.create({
      data: { userId, delta: SIGNUP_FREE_CREDITS, reason: "signup_grant" },
    });
  }

  /** Throws HTTP 402 with a structured body when the balance is insufficient. */
  async consume(userId: string, cost: number, reason: ConsumeReason): Promise<void> {
    await this.prisma.$transaction(
      async (tx) => {
        const agg = await tx.creditLedgerEntry.aggregate({ where: { userId }, _sum: { delta: true } });
        const balance = agg._sum.delta ?? 0;
        if (balance < cost) {
          throw new HttpException(
            { error: "insufficient_credits", balance, required: cost },
            402,
          );
        }
        await tx.creditLedgerEntry.create({ data: { userId, delta: -cost, reason } });
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  }

  /** Returns credits after a fail-closed harness run — the user paid for a
   *  result they never received, so the consumption is reversed. */
  async refundConsumption(userId: string, cost: number): Promise<void> {
    await this.prisma.creditLedgerEntry.create({
      data: { userId, delta: cost, reason: "refund_reversal" },
    });
  }
}
