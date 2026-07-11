import { Inject, Injectable, Logger } from "@nestjs/common";
import { Cron, CronExpression } from "@nestjs/schedule";
import { PrismaService } from "../../common/prisma.service.js";
import { STORAGE_PROVIDER_TOKEN, type StorageProvider } from "../../providers/storage/storage-provider.interface.js";

const CLEANUP_BATCH_SIZE = 100;

/**
 * Enforces the photo-retention policy from the privacy requirements: a
 * FaceCapture whose retentionExpiresAt has passed — or whose consent was
 * revoked — gets its storage object hard-deleted and its raw-landmark
 * reference cleared. The derived (non-reversible) proportion features stay,
 * so historical readings remain displayable; only biometric source data is
 * purged. Deletion failures leave the row untouched so the next run
 * retries — never mark deleted without the storage delete succeeding.
 */
@Injectable()
export class RetentionService {
  private readonly logger = new Logger(RetentionService.name);

  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(STORAGE_PROVIDER_TOKEN) private readonly storage: StorageProvider,
  ) {}

  @Cron(CronExpression.EVERY_HOUR)
  async runScheduledCleanup(): Promise<void> {
    const purged = await this.purgeExpiredCaptures();
    if (purged > 0) this.logger.log(`Retention cleanup purged ${purged} capture(s)`);
  }

  async purgeExpiredCaptures(now: Date = new Date()): Promise<number> {
    const expired = await this.prisma.faceCapture.findMany({
      where: {
        deletedAt: null,
        OR: [{ retentionExpiresAt: { lt: now } }, { consentRecord: { revokedAt: { not: null } } }],
      },
      take: CLEANUP_BATCH_SIZE,
      include: { featureSnapshot: true },
    });

    let purged = 0;
    for (const capture of expired) {
      try {
        await this.storage.delete(capture.storageObjectKey);
      } catch (err) {
        this.logger.error(`Storage delete failed for capture ${capture.id}: ${(err as Error).message} — will retry next run`);
        continue;
      }

      await this.prisma.$transaction([
        this.prisma.faceCapture.update({
          where: { id: capture.id },
          data: { deletedAt: now },
        }),
        ...(capture.featureSnapshot
          ? [
              this.prisma.landmarkFeatureSnapshot.update({
                where: { id: capture.featureSnapshot.id },
                data: { rawLandmarksRef: null },
              }),
            ]
          : []),
      ]);
      purged += 1;
    }

    return purged;
  }
}
