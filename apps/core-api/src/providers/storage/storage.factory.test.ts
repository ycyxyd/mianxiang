import { describe, expect, it } from "vitest";
import { ConfigurationRequiredError } from "@mianxiang/config";
import { createStorageProvider } from "./storage.factory.js";
import { OssStorageProvider } from "./oss-storage.provider.js";
import { CosStorageProvider } from "./cos-storage.provider.js";

// NOTE: ali-oss validates config shape in its constructor (e.g. bucket names
// must be 3-63 chars), so these fixtures must be structurally valid even
// though they are never used against the network.
const OSS_ENV = {
  STORAGE_PROVIDER: "oss",
  ALIYUN_OSS_REGION: "oss-cn-hangzhou",
  ALIYUN_OSS_BUCKET: "test-bucket",
  ALIYUN_OSS_ACCESS_KEY_ID: "test-key-id",
  ALIYUN_OSS_ACCESS_KEY_SECRET: "test-key-secret",
} as NodeJS.ProcessEnv;

const COS_ENV = {
  STORAGE_PROVIDER: "cos",
  TENCENT_COS_REGION: "ap-shanghai",
  TENCENT_COS_BUCKET: "test-bucket-1250000000",
  TENCENT_COS_SECRET_ID: "test-secret-id",
  TENCENT_COS_SECRET_KEY: "test-secret-key",
} as NodeJS.ProcessEnv;

describe("createStorageProvider", () => {
  it("selects the Aliyun OSS implementation for STORAGE_PROVIDER=oss", () => {
    expect(createStorageProvider(OSS_ENV)).toBeInstanceOf(OssStorageProvider);
  });

  it("selects the Tencent COS implementation for STORAGE_PROVIDER=cos", () => {
    expect(createStorageProvider(COS_ENV)).toBeInstanceOf(CosStorageProvider);
  });

  it("fails fast with the provider name when the selected channel is incomplete", () => {
    const { ALIYUN_OSS_ACCESS_KEY_SECRET, ...incomplete } = OSS_ENV;
    try {
      createStorageProvider(incomplete as NodeJS.ProcessEnv);
      expect.fail("expected ConfigurationRequiredError");
    } catch (err) {
      expect(err).toBeInstanceOf(ConfigurationRequiredError);
      expect((err as ConfigurationRequiredError).guidance).toMatch(/ALIYUN_OSS_ACCESS_KEY_SECRET/);
    }
  });

  it("rejects an unknown STORAGE_PROVIDER value instead of guessing a default", () => {
    expect(() => createStorageProvider({ STORAGE_PROVIDER: "s3" } as NodeJS.ProcessEnv)).toThrow(
      ConfigurationRequiredError,
    );
  });
});
