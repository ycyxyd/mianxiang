import { describe, expect, it, vi } from "vitest";
import { RetentionService } from "./retention.service.js";
import type { PrismaService } from "../../common/prisma.service.js";
import type { StorageProvider } from "../../providers/storage/storage-provider.interface.js";

function fakeCapture(id: string, withSnapshot = true) {
  return {
    id,
    storageObjectKey: `captures/user/${id}.jpg`,
    featureSnapshot: withSnapshot ? { id: `snap-${id}` } : null,
  };
}

function buildFakes(captures: ReturnType<typeof fakeCapture>[], storageFailsFor: string[] = []) {
  const updates: unknown[] = [];
  const prisma = {
    faceCapture: {
      findMany: vi.fn().mockResolvedValue(captures),
      update: vi.fn().mockImplementation((args: unknown) => {
        updates.push(args);
        return Promise.resolve({});
      }),
    },
    landmarkFeatureSnapshot: {
      update: vi.fn().mockImplementation((args: unknown) => {
        updates.push(args);
        return Promise.resolve({});
      }),
    },
    $transaction: vi.fn().mockImplementation((ops: Promise<unknown>[]) => Promise.all(ops)),
  } as unknown as PrismaService;

  const deleted: string[] = [];
  const storage: StorageProvider = {
    upload: vi.fn(),
    getSignedUrl: vi.fn(),
    delete: vi.fn().mockImplementation((key: string) => {
      const captureId = key.split("/").pop()?.replace(".jpg", "") ?? "";
      if (storageFailsFor.includes(captureId)) return Promise.reject(new Error("OSS unavailable"));
      deleted.push(key);
      return Promise.resolve();
    }),
  };

  return { prisma, storage, deleted, updates };
}

describe("RetentionService.purgeExpiredCaptures", () => {
  it("deletes storage objects and soft-deletes rows for expired captures", async () => {
    const { prisma, storage, deleted } = buildFakes([fakeCapture("a"), fakeCapture("b")]);
    const service = new RetentionService(prisma, storage);

    const purged = await service.purgeExpiredCaptures();

    expect(purged).toBe(2);
    expect(deleted).toEqual(["captures/user/a.jpg", "captures/user/b.jpg"]);
  });

  it("clears rawLandmarksRef on the feature snapshot when purging", async () => {
    const { prisma, storage, updates } = buildFakes([fakeCapture("a")]);
    const service = new RetentionService(prisma, storage);

    await service.purgeExpiredCaptures();

    const snapshotUpdate = updates.find(
      (u) => (u as { data?: { rawLandmarksRef?: unknown } }).data?.rawLandmarksRef === null,
    );
    expect(snapshotUpdate).toBeTruthy();
  });

  it("never marks a capture deleted when the storage delete fails (retries next run)", async () => {
    const { prisma, storage, updates } = buildFakes([fakeCapture("a"), fakeCapture("b")], ["a"]);
    const service = new RetentionService(prisma, storage);

    const purged = await service.purgeExpiredCaptures();

    expect(purged).toBe(1);
    const deletedAtUpdates = updates.filter((u) => (u as { data?: { deletedAt?: unknown } }).data?.deletedAt);
    expect(deletedAtUpdates).toHaveLength(1);
    expect((deletedAtUpdates[0] as { where: { id: string } }).where.id).toBe("b");
  });
});
