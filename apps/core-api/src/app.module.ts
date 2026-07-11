import { Module } from "@nestjs/common";
import { APP_FILTER } from "@nestjs/core";
import { ScheduleModule } from "@nestjs/schedule";
import { HarnessModule } from "./harness/harness.module.js";
import { DomainModulesModule } from "./modules/modules.module.js";
import { PrismaService } from "./common/prisma.service.js";
import { ConfigurationErrorFilter } from "./common/configuration-error.filter.js";
import { HealthController } from "./health/health.controller.js";

@Module({
  imports: [ScheduleModule.forRoot(), HarnessModule, DomainModulesModule],
  controllers: [HealthController],
  providers: [PrismaService, { provide: APP_FILTER, useClass: ConfigurationErrorFilter }],
})
export class AppModule {}
