import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';

import { AppModule } from '@/app.module';
import { setupApp } from '@/setup-app';
import { setupSwagger } from '@/setup-swagger';
import { ApiConfigService } from '@/shared/services/api-config.service';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  const config = app.get(ApiConfigService);

  setupApp(app);
  if (config.documentationEnabled) setupSwagger(app);
  app.enableShutdownHooks();
  await app.listen(config.port);
}

void bootstrap();
