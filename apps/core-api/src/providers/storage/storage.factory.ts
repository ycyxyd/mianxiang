import { requireProviderConfig } from "@mianxiang/config";
import type { StorageProvider } from "./storage-provider.interface.js";
import { OssStorageProvider } from "./oss-storage.provider.js";
import { CosStorageProvider } from "./cos-storage.provider.js";

/**
 * Env-driven factory used by the Nest ProvidersModule (useFactory). Throws
 * ConfigurationRequiredError at bootstrap — fail-fast, never at request
 * time — if the selected provider's credentials are incomplete.
 */
export function createStorageProvider(env: NodeJS.ProcessEnv = process.env): StorageProvider {
  const config = requireProviderConfig("storage", env);

  if (config.STORAGE_PROVIDER === "oss") {
    return new OssStorageProvider({
      region: config.ALIYUN_OSS_REGION,
      bucket: config.ALIYUN_OSS_BUCKET,
      accessKeyId: config.ALIYUN_OSS_ACCESS_KEY_ID,
      accessKeySecret: config.ALIYUN_OSS_ACCESS_KEY_SECRET,
    });
  }

  return new CosStorageProvider({
    region: config.TENCENT_COS_REGION,
    bucket: config.TENCENT_COS_BUCKET,
    secretId: config.TENCENT_COS_SECRET_ID,
    secretKey: config.TENCENT_COS_SECRET_KEY,
  });
}
