import OSS from "ali-oss";
import type { StorageProvider, UploadResult } from "./storage-provider.interface.js";

interface OssConfig {
  region: string;
  bucket: string;
  accessKeyId: string;
  accessKeySecret: string;
}

/**
 * 阿里云 OSS implementation — the primary China-region object store per the
 * approved plan. Instantiated by the storage factory only after
 * requireProviderConfig("storage") has validated the env, so construction
 * here can assume complete credentials.
 */
export class OssStorageProvider implements StorageProvider {
  private readonly client: OSS;

  constructor(config: OssConfig) {
    this.client = new OSS({
      region: config.region,
      bucket: config.bucket,
      accessKeyId: config.accessKeyId,
      accessKeySecret: config.accessKeySecret,
      secure: true,
    });
  }

  async upload(objectKey: string, data: Buffer, contentType: string): Promise<UploadResult> {
    await this.client.put(objectKey, data, { headers: { "Content-Type": contentType } });
    return { objectKey };
  }

  async getSignedUrl(objectKey: string, expiresSeconds: number): Promise<string> {
    return this.client.signatureUrl(objectKey, { expires: expiresSeconds });
  }

  async delete(objectKey: string): Promise<void> {
    await this.client.delete(objectKey);
  }
}
