-- CreateEnum
CREATE TYPE "PlatformSurface" AS ENUM ('weixin_mp', 'web', 'app_android', 'app_ios', 'app_harmony');

-- CreateEnum
CREATE TYPE "SupportedLocale" AS ENUM ('zh_CN', 'en', 'de');

-- CreateEnum
CREATE TYPE "ConsentPurpose" AS ENUM ('photo_processing', 'biometric_landmark_derivation', 'ai_narrative_generation');

-- CreateEnum
CREATE TYPE "CaptureSource" AS ENUM ('upload', 'camera');

-- CreateEnum
CREATE TYPE "ModerationStatus" AS ENUM ('pending', 'approved', 'rejected');

-- CreateEnum
CREATE TYPE "ReadingStatus" AS ENUM ('pending', 'succeeded', 'failed_closed');

-- CreateEnum
CREATE TYPE "RelationshipMode" AS ENUM ('romantic', 'friendship');

-- CreateEnum
CREATE TYPE "HarnessKind" AS ENUM ('reading', 'compatibility');

-- CreateEnum
CREATE TYPE "HarnessRunStatus" AS ENUM ('succeeded', 'fail_closed');

-- CreateEnum
CREATE TYPE "PaymentProvider" AS ENUM ('wechat_pay', 'alipay', 'apple_iap', 'google_play');

-- CreateEnum
CREATE TYPE "OrderStatus" AS ENUM ('pending', 'paid', 'failed', 'refunded');

-- CreateEnum
CREATE TYPE "PushChannel" AS ENUM ('jpush_device', 'weixin_subscribe_msg');

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "wechatOpenId" TEXT,
    "wechatUnionId" TEXT,
    "phoneHash" TEXT,
    "locale" "SupportedLocale" NOT NULL DEFAULT 'zh_CN',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ConsentRecord" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "purpose" "ConsentPurpose" NOT NULL,
    "policyVersion" TEXT NOT NULL,
    "grantedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "revokedAt" TIMESTAMP(3),

    CONSTRAINT "ConsentRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FaceCapture" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "consentRecordId" TEXT NOT NULL,
    "storageObjectKey" TEXT NOT NULL,
    "captureSource" "CaptureSource" NOT NULL,
    "platformSurface" "PlatformSurface" NOT NULL,
    "moderationStatus" "ModerationStatus" NOT NULL DEFAULT 'pending',
    "retentionExpiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "FaceCapture_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LandmarkFeatureSnapshot" (
    "id" TEXT NOT NULL,
    "captureId" TEXT NOT NULL,
    "derivedFeatures" JSONB NOT NULL,
    "rawLandmarksRef" TEXT,
    "visionServiceVersion" TEXT NOT NULL,
    "ruleEngineVersion" TEXT NOT NULL,
    "computedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LandmarkFeatureSnapshot_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Reading" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "featureSnapshotId" TEXT NOT NULL,
    "harnessRunId" TEXT NOT NULL,
    "output" JSONB,
    "status" "ReadingStatus" NOT NULL DEFAULT 'pending',
    "platformSurface" "PlatformSurface" NOT NULL,
    "locale" "SupportedLocale" NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Reading_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CompatibilityReport" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "personASnapshotId" TEXT NOT NULL,
    "personBSnapshotId" TEXT NOT NULL,
    "relationshipMode" "RelationshipMode" NOT NULL,
    "harnessRunId" TEXT NOT NULL,
    "output" JSONB,
    "status" "ReadingStatus" NOT NULL DEFAULT 'pending',
    "locale" "SupportedLocale" NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CompatibilityReport_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HarnessRun" (
    "id" TEXT NOT NULL,
    "kind" "HarnessKind" NOT NULL,
    "contextPayload" JSONB NOT NULL,
    "constraintConfigVersion" TEXT NOT NULL,
    "attempts" JSONB NOT NULL,
    "finalStatus" "HarnessRunStatus" NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "HarnessRun_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuditPolicyVersion" (
    "version" TEXT NOT NULL,
    "bannedClaimCategories" JSONB NOT NULL,
    "toneRequirement" TEXT NOT NULL,
    "effectiveDate" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AuditPolicyVersion_pkey" PRIMARY KEY ("version")
);

-- CreateTable
CREATE TABLE "Order" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "sku" TEXT NOT NULL,
    "amount" INTEGER NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'CNY',
    "paymentProvider" "PaymentProvider",
    "status" "OrderStatus" NOT NULL DEFAULT 'pending',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Order_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PaymentTransaction" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "providerRef" TEXT NOT NULL,
    "rawCallbackRedacted" JSONB,
    "status" "OrderStatus" NOT NULL,
    "reconciledAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PaymentTransaction_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PushSubscription" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "channel" "PushChannel" NOT NULL,
    "token" TEXT NOT NULL,
    "platform" "PlatformSurface" NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "PushSubscription_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_wechatOpenId_key" ON "User"("wechatOpenId");

-- CreateIndex
CREATE UNIQUE INDEX "User_wechatUnionId_key" ON "User"("wechatUnionId");

-- CreateIndex
CREATE UNIQUE INDEX "User_phoneHash_key" ON "User"("phoneHash");

-- CreateIndex
CREATE INDEX "ConsentRecord_userId_purpose_idx" ON "ConsentRecord"("userId", "purpose");

-- CreateIndex
CREATE INDEX "FaceCapture_userId_idx" ON "FaceCapture"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "LandmarkFeatureSnapshot_captureId_key" ON "LandmarkFeatureSnapshot"("captureId");

-- CreateIndex
CREATE UNIQUE INDEX "Reading_harnessRunId_key" ON "Reading"("harnessRunId");

-- CreateIndex
CREATE INDEX "Reading_userId_idx" ON "Reading"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "CompatibilityReport_harnessRunId_key" ON "CompatibilityReport"("harnessRunId");

-- CreateIndex
CREATE INDEX "CompatibilityReport_userId_idx" ON "CompatibilityReport"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "PaymentTransaction_orderId_key" ON "PaymentTransaction"("orderId");

-- CreateIndex
CREATE INDEX "PushSubscription_userId_idx" ON "PushSubscription"("userId");

-- AddForeignKey
ALTER TABLE "ConsentRecord" ADD CONSTRAINT "ConsentRecord_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FaceCapture" ADD CONSTRAINT "FaceCapture_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FaceCapture" ADD CONSTRAINT "FaceCapture_consentRecordId_fkey" FOREIGN KEY ("consentRecordId") REFERENCES "ConsentRecord"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LandmarkFeatureSnapshot" ADD CONSTRAINT "LandmarkFeatureSnapshot_captureId_fkey" FOREIGN KEY ("captureId") REFERENCES "FaceCapture"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Reading" ADD CONSTRAINT "Reading_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Reading" ADD CONSTRAINT "Reading_featureSnapshotId_fkey" FOREIGN KEY ("featureSnapshotId") REFERENCES "LandmarkFeatureSnapshot"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Reading" ADD CONSTRAINT "Reading_harnessRunId_fkey" FOREIGN KEY ("harnessRunId") REFERENCES "HarnessRun"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CompatibilityReport" ADD CONSTRAINT "CompatibilityReport_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CompatibilityReport" ADD CONSTRAINT "CompatibilityReport_personASnapshotId_fkey" FOREIGN KEY ("personASnapshotId") REFERENCES "LandmarkFeatureSnapshot"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CompatibilityReport" ADD CONSTRAINT "CompatibilityReport_personBSnapshotId_fkey" FOREIGN KEY ("personBSnapshotId") REFERENCES "LandmarkFeatureSnapshot"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CompatibilityReport" ADD CONSTRAINT "CompatibilityReport_harnessRunId_fkey" FOREIGN KEY ("harnessRunId") REFERENCES "HarnessRun"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Order" ADD CONSTRAINT "Order_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaymentTransaction" ADD CONSTRAINT "PaymentTransaction_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PushSubscription" ADD CONSTRAINT "PushSubscription_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
