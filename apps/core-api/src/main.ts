import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import { loadConfig, ConfigurationRequiredError } from "@mianxiang/config";
import { AppModule } from "./app.module.js";

async function bootstrap(): Promise<void> {
  try {
    loadConfig(process.env);
  } catch (err) {
    if (err instanceof ConfigurationRequiredError) {
      // eslint-disable-next-line no-console
      console.error(`\n[bootstrap] ${err.guidance}\n`);
      process.exit(1);
    }
    throw err;
  }

  const app = await NestFactory.create(AppModule);
  const config = loadConfig(process.env);
  await app.listen(config.PORT);
  // eslint-disable-next-line no-console
  console.log(`core-api listening on port ${config.PORT}`);
}

bootstrap();
