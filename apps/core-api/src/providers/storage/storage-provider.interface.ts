export const STORAGE_PROVIDER_TOKEN = "STORAGE_PROVIDER_TOKEN";

export interface UploadResult {
  objectKey: string;
}

/**
 * Provider abstraction per the plan's provider layer: one interface, a
 * China-region concrete implementation selected via STORAGE_PROVIDER env
 * (oss today, cos as the documented alternative), with international
 * providers (S3) as a future slot — added by implementing this interface,
 * never by branching business logic.
 */
export interface StorageProvider {
  /** Uploads a private object and returns its key. Keys are namespaced by caller (e.g. captures/<uuid>.jpg). */
  upload(objectKey: string, data: Buffer, contentType: string): Promise<UploadResult>;

  /** Time-limited read URL for a private object. */
  getSignedUrl(objectKey: string, expiresSeconds: number): Promise<string>;

  /** Hard-deletes an object — used by the consent/retention cleanup job. Idempotent. */
  delete(objectKey: string): Promise<void>;
}
