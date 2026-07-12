import { Module } from "@nestjs/common";
import { PrismaService } from "../common/prisma.service.js";
import { HarnessModule } from "../harness/harness.module.js";
import { JwtService } from "./auth/jwt.service.js";
import { SessionGuard } from "./auth/session.guard.js";
import { AuthController } from "./auth/auth.controller.js";
import { ConsentController } from "./consent/consent.controller.js";
import { RetentionService } from "./consent/retention.service.js";
import { CapturesController } from "./captures/captures.controller.js";
import { CapturesService } from "./captures/captures.service.js";
import { ReadingsController } from "./readings/readings.controller.js";
import { ReadingsService } from "./readings/readings.service.js";
import { CompatibilityController } from "./compatibility/compatibility.controller.js";
import { CompatibilityService } from "./compatibility/compatibility.service.js";
import { VisionClientService } from "../vision/vision-client.service.js";
import { FeatureExtractionService } from "../vision/feature-extraction.service.js";
import { STORAGE_PROVIDER_TOKEN } from "../providers/storage/storage-provider.interface.js";
import { createStorageProvider } from "../providers/storage/storage.factory.js";
import { PaymentChannelRegistry } from "../providers/payment/payment-channel.registry.js";
import { OtpService } from "./auth/otp.service.js";
import { WechatAuthService } from "./auth/wechat-auth.service.js";
import { PushService } from "./push/push.service.js";
import { PushController } from "./push/push.controller.js";
import { CreditsService } from "./credits/credits.service.js";
import { OrdersService } from "./orders/orders.service.js";
import { OrdersController } from "./orders/orders.controller.js";
import { PaymentNotifyController } from "./orders/payment-notify.controller.js";

@Module({
  imports: [HarnessModule],
  controllers: [
    AuthController,
    ConsentController,
    CapturesController,
    ReadingsController,
    CompatibilityController,
    OrdersController,
    PaymentNotifyController,
    PushController,
  ],
  providers: [
    PrismaService,
    JwtService,
    SessionGuard,
    VisionClientService,
    FeatureExtractionService,
    CapturesService,
    ReadingsService,
    CompatibilityService,
    RetentionService,
    CreditsService,
    OrdersService,
    PaymentChannelRegistry,
    OtpService,
    WechatAuthService,
    PushService,
    {
      provide: STORAGE_PROVIDER_TOKEN,
      // Fail-fast at bootstrap: an incomplete OSS/COS config prevents the app
      // from starting rather than surfacing at first upload.
      useFactory: () => createStorageProvider(process.env),
    },
  ],
})
export class DomainModulesModule {}
