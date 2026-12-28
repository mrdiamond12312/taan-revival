import { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { afterAll, beforeAll, expect, it } from 'vitest';

import { createApp } from './create-app';

let app: NestExpressApplication;

beforeAll(async () => {
  app = await createApp();
});

afterAll(() => app.close());

it('answers in the response envelope', async () => {
  const response = await request(app.getHttpServer()).get('/api/v1/health').expect(200);

  expect(response.body).toEqual({
    result: { data: { status: 'ok' } },
    meta: { statusCode: 200, message: '', error: '' },
  });
});
