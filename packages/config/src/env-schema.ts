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
  /** Public https base URL of core-api — payment providers deliver async
   *  notifications here, so in production it must be internet-reachable. */
  PUBLIC_API_BASE_URL: z.string().url().default("http://127.0.0.1:3000"),
  /** Free analysis credits granted once per new user (0 disables the grant). */
  SIGNUP_FREE_CREDITS: z.coerce.number().int().min(0).default(1),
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

// Push channels are validated independently (same pattern as payments):
// JPush covers native apps, WeChat one-time subscribe messages cover the
// mini program — a deployment may run either without the other.
const jpushSchema = z.object({
  JPUSH_APP_KEY: z.string().min(1),
  JPUSH_MASTER_SECRET: z.string().min(1),
});

const weixinSubscribeSchema = z.object({
  WECHAT_MP_APP_ID: z.string().min(1),
  WECHAT_MP_APP_SECRET: z.string().min(1),
  /** Approved 一次性订阅消息 template for "result ready" notifications. */
  WECHAT_MP_SUBSCRIBE_TEMPLATE_ID: z.string().min(1),
});

const pushSchema = jpushSchema.merge(weixinSubscribeSchema);

// Same two variables as pushSchema's WeChat pair, validated independently so
// WeChat login (jscode2session) can be configured without JPush credentials.
const wechatMpSchema = z.object({
  WECHAT_MP_APP_ID: z.string().min(1),
  WECHAT_MP_APP_SECRET: z.string().min(1),
});

// WeChat Pay and Alipay are validated separately so a merchant that has only
// onboarded one channel can run with the other disabled — the unconfigured
// channel throws ConfigurationRequiredError at its own factory, not at boot.
const wechatPaySchema = z.object({
  WECHAT_PAY_MCH_ID: z.string().min(1),
  WECHAT_PAY_API_V3_KEY: z.string().min(1),
  WECHAT_PAY_APP_ID: z.string().min(1),
  WECHAT_PAY_PRIVATE_KEY_PATH: z.string().min(1),
  WECHAT_PAY_CERT_SERIAL_NO: z.string().min(1),
});

const alipaySchema = z.object({
  ALIPAY_APP_ID: z.string().min(1),
  ALIPAY_PRIVATE_KEY: z.string().min(1),
  ALIPAY_PUBLIC_KEY: z.string().min(1),
  ALIPAY_GATEWAY: z.string().url().default("https://openapi.alipay.com/gateway.do"),
});

const paymentSchema = wechatPaySchema.merge(alipaySchema);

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
  wechat_pay: wechatPaySchema,
  alipay: alipaySchema,
  wechat_mp: wechatMpSchema,
  jpush: jpushSchema,
  weixin_subscribe: weixinSubscribeSchema,
} as const;
