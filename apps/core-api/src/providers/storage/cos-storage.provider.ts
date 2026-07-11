import COS from "cos-nodejs-sdk-v5";
import type { StorageProvider, UploadResult } from "./storage-provider.interface.js";

interface CosConfig {
  region: string;
  bucket: string;
  secretId: string;
  secretKey: string;
}

/** 腾讯云 COS implementation — the documented alternative China-region store,
 *  selected via STORAGE_PROVIDER=cos. */
export class CosStorageProvider implements StorageProvider {
  private readonly client: COS;

  constructor(private readonly config: CosConfig) {
    this.client = new COS({ SecretId: config.secretId, SecretKey: config.secretKey });
  }

  async upload(objectKey: string, data: Buffer, contentType: string): Promise<UploadResult> {
    await this.client.putObject({
      Bucket: this.config.bucket,
      Region: this.config.region,
      Key: objectKey,
      Body: data,
      ContentType: contentType,
    });
    return { objectKey };
  }

  async getSignedUrl(objectKey: string, expiresSeconds: number): Promise<string> {
    return new Promise((resolve, reject) => {
      this.client.getObjectUrl(
        {
          Bucket: this.config.bucket,
          Region: this.config.region,
          Key: objectKey,
          Sign: true,
          Expires: expiresSeconds,
        },
        (err, data) => (err ? reject(err) : resolve(data.Url)),
      );
    });
  }

  async delete(objectKey: string): Promise<void> {
    await this.client.deleteObject({
      Bucket: this.config.bucket,
      Region: this.config.region,
      Key: objectKey,
    });
  }
}
