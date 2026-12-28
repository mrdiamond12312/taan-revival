import { ClassSerializerInterceptor, ValidationPipe } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';

import { SerializerInterceptor } from '@/interceptors/serializer-interceptor';

export const API_PREFIX = 'api/v1';

/** What every request goes through, in the server and in its tests. */
export function setupApp(app: NestExpressApplication): void {
  app.setGlobalPrefix(API_PREFIX);
  // Behind nginx or Vite, the login limit needs the address they pass on, not their own.
  app.set('trust proxy', 'loopback, uniquelocal');
  app.useGlobalPipes(
    new ValidationPipe({
      transform: true,
      whitelist: true,
      forbidNonWhitelisted: true,
      forbidUnknownValues: true,
    }),
  );
  app.useGlobalInterceptors(
    new SerializerInterceptor(),
    new ClassSerializerInterceptor(app.get(Reflector)),
  );
}
