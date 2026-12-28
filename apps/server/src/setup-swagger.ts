import { INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';

import { API_PREFIX } from '@/setup-app';

export function setupSwagger(app: INestApplication): void {
  const document = SwaggerModule.createDocument(
    app,
    new DocumentBuilder().setTitle('TAAN Web API').build(),
  );
  SwaggerModule.setup(`${API_PREFIX}/documentation`, app, document);
}
