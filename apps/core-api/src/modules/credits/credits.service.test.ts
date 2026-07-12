import { describe, expect, it, vi } from "vitest";
import { HttpException } from "@nestjs/common";
import { CreditsService } from "./credits.service.js";
import type { PrismaService } from "../../common/prisma.service.js";

function buildPrisma(balance: number) {
  const creates: Record<string, unknown>[] = [];
  const tx = {
    creditLedgerEntry: {
      aggregate: vi.fn().mockResolvedValue({ _sum: { delta: balance } }),
      create: vi.fn().mockImplementation((args: { data: Record<string, unknown> }) => {
        creates.push(args.data);
        return Promise.resolve({});
      }),
    },
  };
  const prisma = {
    creditLedgerEntry: tx.creditLedgerEntry,
    $transaction: vi.fn().mockImplementation(async (fn: (t: typeof tx) => Promise<void>) => fn(tx)),
  } as unknown as PrismaService;
  return { prisma, creates };
}

describe("CreditsService", () => {
  it("consume writes a negative ledger delta when the balance covers the cost", async () => {
    const { prisma, creates } = buildPrisma(3);
    const service = new CreditsService(prisma);

    await service.consume("u1", 2, "compatibility_consumed");

    expect(creates[0]).toMatchObject({ userId: "u1", delta: -2, reason: "compatibility_consumed" });
  });

  it("consume throws HTTP 402 with a structured body when credits are insufficient", async () => {
    const { prisma, creates } = buildPrisma(1);
    const service = new CreditsService(prisma);

    const err = await service.consume("u1", 2, "compatibility_consumed").catch((e: unknown) => e);

    expect(err).toBeInstanceOf(HttpException);
    expect((err as HttpException).getStatus()).toBe(402);
    expect((err as HttpException).getResponse()).toMatchObject({
      error: "insufficient_credits",
      balance: 1,
      required: 2,
    });
    expect(creates).toHaveLength(0);
  });

  it("refundConsumption writes a positive reversal entry", async () => {
    const { prisma, creates } = buildPrisma(0);
    const service = new CreditsService(prisma);

    await service.refundConsumption("u1", 1);

    expect(creates[0]).toMatchObject({ userId: "u1", delta: 1, reason: "refund_reversal" });
  });

  it("getBalance treats an empty ledger as zero", async () => {
    const prisma = {
      creditLedgerEntry: { aggregate: vi.fn().mockResolvedValue({ _sum: { delta: null } }) },
    } as unknown as PrismaService;
    const service = new CreditsService(prisma);

    expect(await service.getBalance("u1")).toBe(0);
  });
});
