import { describe, expect, it } from "vitest";
import { loadConfig, requireProviderConfig } from "./load-config.js";
import { ConfigurationRequiredError } from "./configuration-required-error.js";

const validEnv: NodeJS.ProcessEnv = {
  NODE_ENV: "test",
  PORT: "3000",
  DATABASE_URL: "postgresql://user:pass@localhost:5432/mianxiang",
  REDIS_URL: "redis://localhost:6379",
  JWT_SECRET: "a".repeat(32),
  VISION_SERVICE_URL: "http://localhost:8001",
  ANTHROPIC_API_KEY: "sk-ant-test",
  STORAGE_PROVIDER: "oss",
  ALIYUN_OSS_REGION: "oss-cn-hangzhou",
  ALIYUN_OSS_BUCKET: "mianxiang-test",
  ALIYUN_OSS_ACCESS_KEY_ID: "id",
  ALIYUN_OSS_ACCESS_KEY_SECRET: "secret",
  SMS_PROVIDER: "aliyun",
  ALIYUN_SMS_ACCESS_KEY_ID: "id",
  ALIYUN_SMS_ACCESS_KEY_SECRET: "secret",
  ALIYUN_SMS_SIGN_NAME: "mianxiang",
  ALIYUN_SMS_TEMPLATE_CODE: "SMS_000000",
  JPUSH_APP_KEY: "key",
  JPUSH_MASTER_SECRET: "secret",
  WECHAT_MP_APP_ID: "wx000",
  WECHAT_MP_APP_SECRET: "secret",
  WECHAT_MP_SUBSCRIBE_TEMPLATE_ID: "tmpl-000",
  WECHAT_PAY_MCH_ID: "1900000",
  WECHAT_PAY_API_V3_KEY: "a".repeat(32),
  WECHAT_PAY_APP_ID: "wx000",
  WECHAT_PAY_PRIVATE_KEY_PATH: "/secrets/wechat.pem",
  WECHAT_PAY_CERT_SERIAL_NO: "serial",
  ALIPAY_APP_ID: "2021000000",
  ALIPAY_PRIVATE_KEY: "priv",
  ALIPAY_PUBLIC_KEY: "pub",
};

describe("loadConfig", () => {
  it("parses a fully-configured environment", () => {
    const config = loadConfig(validEnv);
    expect(config.ANTHROPIC_API_KEY).toBe("sk-ant-test");
    expect(config.HARNESS_MAX_ATTEMPTS).toBe(3);
  });

  it("throws ConfigurationRequiredError naming the missing Anthropic key, not a generic error", () => {
    const { ANTHROPIC_API_KEY, ...withoutAnthropic } = validEnv;
    try {
      loadConfig(withoutAnthropic);
      expect.fail("expected ConfigurationRequiredError");
    } catch (err) {
      expect(err).toBeInstanceOf(ConfigurationRequiredError);
      const configErr = err as ConfigurationRequiredError;
      expect(configErr.missingVars).toContain("ANTHROPIC_API_KEY");
      expect(configErr.guidance).toMatch(/ANTHROPIC_API_KEY/);
    }
  });

  it("never returns a partially-valid config object on failure (fail-closed)", () => {
    const { DATABASE_URL, ...withoutDb } = validEnv;
    expect(() => loadConfig(withoutDb)).toThrow(ConfigurationRequiredError);
  });
});

describe("requireProviderConfig", () => {
  it("validates only the requested provider domain", () => {
    const smsOnly = requireProviderConfig("sms", validEnv);
    expect(smsOnly.ALIYUN_SMS_SIGN_NAME).toBe("mianxiang");
  });

  it("reports the payment provider by name when Alipay keys are absent", () => {
    const { ALIPAY_PRIVATE_KEY, ...withoutAlipay } = validEnv;
    try {
      requireProviderConfig("payment", withoutAlipay);
      expect.fail("expected ConfigurationRequiredError");
    } catch (err) {
      expect(err).toBeInstanceOf(ConfigurationRequiredError);
      expect((err as ConfigurationRequiredError).provider).toBe("payment");
    }
  });
});
