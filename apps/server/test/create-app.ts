import { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';

import { AppModule } from '@/app.module';
import { setupApp } from '@/setup-app';

export async function createApp(): Promise<NestExpressApplication> {
  const testingModule = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app = testingModule.createNestApplication<NestExpressApplication>();
  setupApp(app);
  return app.init();
}
