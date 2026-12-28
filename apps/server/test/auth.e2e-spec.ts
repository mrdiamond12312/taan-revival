import { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { afterAll, beforeAll, expect, it } from 'vitest';

import { ATTEMPTS_PER_WINDOW } from '@/modules/auth/guards/login-limit.guard';

import { createApp } from './create-app';

const credentials = { userName: 'Player_1', password: 'correct horse' };

let app: NestExpressApplication;

const post = (path: string, body: object, address = '10.0.0.1') =>
  request(app.getHttpServer())
    .post(`/api/v1/auth/${path}`)
    .set('X-Forwarded-For', address)
    .send(body);

const getProfile = (cookie: string) =>
  request(app.getHttpServer()).get('/api/v1/auth/profile').set('Cookie', cookie);

const dataOf = (response: request.Response): unknown =>
  (response.body as { result: { data: unknown } }).result.data;

beforeAll(async () => {
  app = await createApp();
});

afterAll(() => app.close());

it('makes an account for a new name, and signs in with a cookie scripts cannot read', async () => {
  const registered = await post('login', credentials).expect(200);
  expect(dataOf(registered)).toEqual({
    id: expect.any(String) as string,
    userName: 'Player_1',
    name: null,
    sex: null,
    exp: 0,
    gold: 0,
    silver: 0,
  });

  const response = await post('login', credentials).expect(200);
  expect(dataOf(response)).toEqual(dataOf(registered));
  const cookie = response.get('Set-Cookie')?.[0] ?? '';
  expect(cookie).toMatch(/^session=.+HttpOnly; SameSite=Lax$/);

  const profile = await getProfile(cookie).expect(200);
  expect(dataOf(profile)).toEqual(dataOf(registered));
});

it('clears the cookie on logout', async () => {
  const response = await post('logout', {}).expect(200);
  expect(response.get('Set-Cookie')?.[0]).toMatch(/^session=; .*Expires=Thu, 01 Jan 1970/);
});

it('refuses a wrong password for a taken name, whatever its case', async () => {
  const wrong = { userName: 'pLAYER_1', password: 'wrong password' };
  await post('login', wrong).expect(401);
  // And the account is as it was.
  await post('login', credentials).expect(200);
  await post('login', wrong).expect(401);
});

it('makes one account when a new name is sent twice at once', async () => {
  const twin = { ...credentials, userName: 'twin' };
  const answers = await Promise.all([post('login', twin), post('login', twin)]);
  const statuses = answers.map(({ status }) => status);
  expect(statuses).toContain(200);
  expect(statuses.every((status) => status === 200 || status === 401)).toBe(true);
});

it.each([
  { ...credentials, userName: 'no spaces' },
  { ...credentials, userName: 'ab' },
  { ...credentials, password: 'short' },
  { ...credentials, password: 'é'.repeat(40) },
  { ...credentials, isAdmin: true },
  { userName: ['Player_1'], password: { length: 10 } },
  [credentials],
])('refuses a bad body: %j', async (body) => {
  await post('login', body, '10.0.0.4').expect(400);
});

it('refuses a profile without a cookie, or with a forged one', async () => {
  await request(app.getHttpServer()).get('/api/v1/auth/profile').expect(401);
  await getProfile('session=a.b.c').expect(401);
});

it('limits login attempts by address', async () => {
  const wrong = { ...credentials, password: 'wrong password' };
  for (let attempt = 0; attempt < ATTEMPTS_PER_WINDOW; attempt++) {
    await post('login', wrong, '10.0.0.2').expect(401);
  }
  await post('login', credentials, '10.0.0.2').expect(429);
  await post('login', credentials, '10.0.0.3').expect(200);
});

it('reverts and reapplies its migrations', async () => {
  const dataSource = app.get(DataSource);
  for (let left = dataSource.migrations.length; left > 0; left--) {
    await dataSource.undoLastMigration();
  }
  expect(await dataSource.query("SELECT to_regclass('users') AS name")).toEqual([{ name: null }]);
  await dataSource.runMigrations();
});
