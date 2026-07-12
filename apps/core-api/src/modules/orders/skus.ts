/**
 * Credit SKU catalog. Prices are in cents (分); the credit balance itself is
 * the SUM(delta) of CreditLedgerEntry rows. Cashier descriptions deliberately
 * use the repositioned "分析额度" wording so the same strings are safe on
 * every payment surface, including WeChat's.
 */
export interface CreditSku {
  sku: string;
  credits: number;
  amountCents: number;
  /** Shown in the provider cashier (WeChat/Alipay 商品描述). */
  cashierDescription: string;
}

export const CREDIT_SKUS: Record<string, CreditSku> = {
  "credits.single": {
    sku: "credits.single",
    credits: 1,
    amountCents: 990,
    cashierDescription: "识己 · 1次AI洞察额度",
  },
  "credits.bundle5": {
    sku: "credits.bundle5",
    credits: 5,
    amountCents: 3990,
    cashierDescription: "识己 · 5次AI洞察额度",
  },
  "credits.bundle20": {
    sku: "credits.bundle20",
    credits: 20,
    amountCents: 12900,
    cashierDescription: "识己 · 20次AI洞察额度",
  },
};

export const READING_CREDIT_COST = 1;
export const COMPATIBILITY_CREDIT_COST = 2;
