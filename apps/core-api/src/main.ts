import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import { requireProviderConfig, ConfigurationRequiredError } from "@mianxiang/config";
import { AppModule } from "./app.module.js";

async function bootstrap(): Promise<void> {
  // Only the core schema (DB/Redis/JWT/vision-service) gates process start.
  // Each provider domain fail-fasts when its own module loads (e.g. the
  // storage factory in DomainModulesModule) or lazily at first use with a
  // ConfigurationRequiredError surfaced by ConfigurationErrorFilter — so a
  // dev server for Phase 1 readings doesn't demand WeChat Pay merchant
  // credentials, while still never faking success for unconfigured features.
  let config: ReturnType<typeof requireProviderConfig<"core">>;
  try {
    config = requireProviderConfig("core", process.env);
  } catch (err) {
    if (err instanceof ConfigurationRequiredError) {
      // eslint-disable-next-line no-console
      console.error(`\n[bootstrap] ${err.guidance}\n`);
      process.exit(1);
    }
    throw err;
  }

  try {
    const app = await NestFactory.create(AppModule);
    await app.listen(config.PORT);
    // eslint-disable-next-line no-console
    console.log(`core-api listening on port ${config.PORT}`);
  } catch (err) {
    if (err instanceof ConfigurationRequiredError) {
      // A provider module (e.g. storage) is unconfigured — exit with its
      // precise guidance instead of a stack trace.
      // eslint-disable-next-line no-console
      console.error(`\n[bootstrap] ${err.guidance}\n`);
      process.exit(1);
    }
    throw err;
  }
}

bootstrap();
