-- CreateEnum
CREATE TYPE "CaptureKind" AS ENUM ('face', 'palm');

-- CreateEnum
CREATE TYPE "CreditReason" AS ENUM ('signup_grant', 'purchase', 'reading_consumed', 'compatibility_consumed', 'refund_reversal');

-- AlterEnum
BEGIN;
CREATE TYPE "RelationshipMode_new" AS ENUM ('new_acquaintance', 'friend', 'colleague', 'classmate', 'romantic', 'spouse', 'sibling');
ALTER TABLE "CompatibilityReport" ALTER COLUMN "relationshipMode" TYPE "RelationshipMode_new" USING ((CASE "relationshipMode"::text WHEN 'friendship' THEN 'friend' ELSE "relationshipMode"::text END)::"RelationshipMode_new");
ALTER TYPE "RelationshipMode" RENAME TO "RelationshipMode_old";
ALTER TYPE "RelationshipMode_new" RENAME TO "RelationshipMode";
DROP TYPE "RelationshipMode_old";
COMMIT;

-- AlterTable
ALTER TABLE "CompatibilityReport" ADD COLUMN     "personAPalmSnapshotId" TEXT,
ADD COLUMN     "personBPalmSnapshotId" TEXT;

-- AlterTable
ALTER TABLE "FaceCapture" ADD COLUMN     "kind" "CaptureKind" NOT NULL DEFAULT 'face';

-- AlterTable
ALTER TABLE "Order" ADD COLUMN     "tradeNo" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "Reading" ADD COLUMN     "palmSnapshotId" TEXT;

-- CreateTable
CREATE TABLE "CreditLedgerEntry" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "delta" INTEGER NOT NULL,
    "reason" "CreditReason" NOT NULL,
    "orderId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CreditLedgerEntry_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "CreditLedgerEntry_userId_idx" ON "CreditLedgerEntry"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "Order_tradeNo_key" ON "Order"("tradeNo");

-- AddForeignKey
ALTER TABLE "Reading" ADD CONSTRAINT "Reading_palmSnapshotId_fkey" FOREIGN KEY ("palmSnapshotId") REFERENCES "LandmarkFeatureSnapshot"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CompatibilityReport" ADD CONSTRAINT "CompatibilityReport_personAPalmSnapshotId_fkey" FOREIGN KEY ("personAPalmSnapshotId") REFERENCES "LandmarkFeatureSnapshot"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CompatibilityReport" ADD CONSTRAINT "CompatibilityReport_personBPalmSnapshotId_fkey" FOREIGN KEY ("personBPalmSnapshotId") REFERENCES "LandmarkFeatureSnapshot"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CreditLedgerEntry" ADD CONSTRAINT "CreditLedgerEntry_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

