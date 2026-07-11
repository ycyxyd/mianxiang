import { z } from "zod";

/**
 * Each provider domain is its own zod object so a missing-config error can name
 * exactly which provider is unconfigured, per the project rule: never fake success,
 * always surface a precise configuration prompt.
 */

const coreSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(3000),
  DATABASE_URL: z.string().url().or(z.string().startsWith("postgresql://")),
  REDIS_URL: z.string().url().or(z.string().startsWith("redis://")),
  JWT_SECRET: z.string().min(32, "JWT_SECRET must be at least 32 characters"),
  VISION_SERVICE_URL: z.string().url(),
  CONSENT_POLICY_VERSION: z.string().min(1).default("2026-07-11"),
});

const anthropicSchema = z.object({
  ANTHROPIC_API_KEY: z.string().min(1, "ANTHROPIC_API_KEY is required for the reading/compatibility harness"),
  ANTHROPIC_NARRATIVE_MODEL: z.string().min(1).default("claude-sonnet-5"),
  ANTHROPIC_POLICY_MODEL: z.string().min(1).default("claude-haiku-4-5-20251001"),
  HARNESS_MAX_ATTEMPTS: z.coerce.number().int().min(1).max(5).default(3),
});

const storageSchema = z.discriminatedUnion("STORAGE_PROVIDER", [
  z.object({
    STORAGE_PROVIDER: z.literal("oss"),
    ALIYUN_OSS_REGION: z.string().min(1),
    ALIYUN_OSS_BUCKET: z.string().min(1),
    ALIYUN_OSS_ACCESS_KEY_ID: z.string().min(1),
    ALIYUN_OSS_ACCESS_KEY_SECRET: z.string().min(1),
  }),
  z.object({
    STORAGE_PROVIDER: z.literal("cos"),
    TENCENT_COS_REGION: z.string().min(1),
    TENCENT_COS_BUCKET: z.string().min(1),
    TENCENT_COS_SECRET_ID: z.string().min(1),
    TENCENT_COS_SECRET_KEY: z.string().min(1),
  }),
]);

const smsSchema = z.object({
  SMS_PROVIDER: z.literal("aliyun").default("aliyun"),
  ALIYUN_SMS_ACCESS_KEY_ID: z.string().min(1),
  ALIYUN_SMS_ACCESS_KEY_SECRET: z.string().min(1),
  ALIYUN_SMS_SIGN_NAME: z.string().min(1),
  ALIYUN_SMS_TEMPLATE_CODE: z.string().min(1),
});

const pushSchema = z.object({
  JPUSH_APP_KEY: z.string().min(1),
  JPUSH_MASTER_SECRET: z.string().min(1),
  WECHAT_MP_APP_ID: z.string().min(1),
  WECHAT_MP_APP_SECRET: z.string().min(1),
});

const paymentSchema = z.object({
  WECHAT_PAY_MCH_ID: z.string().min(1),
  WECHAT_PAY_API_V3_KEY: z.string().min(1),
  WECHAT_PAY_APP_ID: z.string().min(1),
  WECHAT_PAY_PRIVATE_KEY_PATH: z.string().min(1),
  WECHAT_PAY_CERT_SERIAL_NO: z.string().min(1),
  ALIPAY_APP_ID: z.string().min(1),
  ALIPAY_PRIVATE_KEY: z.string().min(1),
  ALIPAY_PUBLIC_KEY: z.string().min(1),
});

export const envSchema = coreSchema
  .merge(anthropicSchema)
  .merge(smsSchema)
  .merge(pushSchema)
  .merge(paymentSchema)
  .and(storageSchema);

export type AppEnv = z.infer<typeof envSchema>;

export const providerEnvSchemas = {
  core: coreSchema,
  anthropic: anthropicSchema,
  storage: storageSchema,
  sms: smsSchema,
  push: pushSchema,
  payment: paymentSchema,
} as const;
