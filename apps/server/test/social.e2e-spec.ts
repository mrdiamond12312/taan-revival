import { AddressInfo } from 'node:net';

import { NestExpressApplication } from '@nestjs/platform-express';
import { getRepositoryToken } from '@nestjs/typeorm';
import {
  GUILD_PRICE,
  POSTAGE,
  TClientMessages,
  TGuild,
  TLetter,
  TMatchState,
  TPlayerInfo,
  TRankingPage,
  TReply,
  TServerMessages,
  TSoulMates,
} from '@taan/game';
import { io, Socket } from 'socket.io-client';
import request from 'supertest';
import { Repository } from 'typeorm';
import { afterAll, beforeAll, expect, it } from 'vitest';

import { SocialGateway } from '@/modules/social/gateways/social.gateway';
import { ChatLimitService } from '@/modules/social/services/chat-limit.service';
import { RankingService } from '@/modules/social/services/ranking.service';
import { SoulMateService } from '@/modules/social/services/soul-mate.service';
import { UserEntity } from '@/modules/user/domains/entities/user.entity';

import { createApp } from './create-app';

type TClient = Socket<TServerMessages, TClientMessages>;

const NAMES = ['anna', 'bao', 'chi'] as const;
const GOLD = 10_000;
/** Level 11 takes less. */
const EXP = 100_000;

let app: NestExpressApplication;
const clients = {} as Record<(typeof NAMES)[number], TClient>;
const ids = {} as Record<(typeof NAMES)[number], string>;

const getUsers = () => app.get<Repository<UserEntity>>(getRepositoryToken(UserEntity));
const getGold = async (name: string) => (await getUsers().findOneByOrFail({ userName: name })).gold;

const send = async <T = null>(client: TClient, ...message: unknown[]): Promise<TReply<T>> =>
  (await (client as unknown as Socket)
    .timeout(5000)
    .emitWithAck(...(message as [string]))) as TReply<T>;
const sendOk = async <T = null>(client: TClient, ...message: unknown[]): Promise<T> => {
  const reply = await send<T>(client, ...message);
  if (!reply.ok) throw new Error(`${String(message[0])}: ${reply.reason}`);
  return reply.data;
};
const next = <K extends keyof TServerMessages>(
  client: TClient,
  event: K,
): Promise<Parameters<TServerMessages[K]>[0]> =>
  new Promise((resolve) => {
    (client as unknown as Socket).once(event as string, resolve);
  });

beforeAll(async () => {
  app = await createApp();
  await app.listen(0);
  // This is about the answers, not about how fast they may be asked for.
  app.get(ChatLimitService).check = () => undefined;
  for (const [index, userName] of NAMES.entries()) {
    const response = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ userName, password: 'correct horse' })
      .expect(200);
    await getUsers().update(
      { userName },
      // Anna is a woman, the others are men.
      { name: userName, sex: index === 0 ? 2 : 1, gold: GOLD, exp: EXP - index },
    );
    ids[userName] = (await getUsers().findOneByOrFail({ userName })).id;
    const { port } = app.getHttpServer().address() as AddressInfo;
    const client: TClient = io(`http://localhost:${port}`, {
      forceNew: true,
      reconnection: false,
      extraHeaders: {
        cookie: response.get('Set-Cookie')?.[0]?.split(';')[0] ?? '',
        origin: 'http://localhost:3000',
      },
    });
    clients[userName] = client;
    await new Promise<void>((resolve, reject) => {
      client.on('connect', resolve);
      client.on('connect_error', reject);
    });
  }
});

afterAll(async () => {
  for (const client of Object.values(clients)) client.disconnect();
  await app.close();
});

it('ranks everyone by experience, and says who moved', async () => {
  const ranking = app.get(RankingService);
  await ranking.update();
  const before = await sendOk<TRankingPage>(clients.bao, 'ranking:page', { name: 'BAO' });
  const find = ({ rows }: TRankingPage, name: string) => rows.find((row) => row.name === name);
  expect(before).toMatchObject({ foundId: ids.bao, ownRank: find(before, 'bao')?.rank });
  expect((find(before, 'bao')?.rank ?? 0) - (find(before, 'anna')?.rank ?? 0)).toBe(1);

  await getUsers().update({ userName: 'bao' }, { exp: EXP + 1 });
  // Not before the next update.
  expect(await sendOk(clients.bao, 'ranking:page', { name: 'bao' })).toEqual(before);
  await ranking.update();
  const after = await sendOk<TRankingPage>(clients.bao, 'ranking:page', {
    rank: find(before, 'anna')?.rank,
  });
  expect(find(after, 'bao')).toMatchObject({ change: 1, exp: EXP + 1 });
  expect(find(after, 'anna')).toMatchObject({ change: -1 });
  expect(await send(clients.bao, 'ranking:page', { name: 'nobody' })).toMatchObject({ ok: false });
  expect(await send(clients.bao, 'ranking:page', { page: -1 })).toMatchObject({ ok: false });
  expect(await sendOk<TRankingPage>(clients.bao, 'ranking:page', { page: 999 })).toMatchObject({
    page: after.pageCount - 1,
  });
});

it('delivers letters for their postage, love letters only to the other sex', async () => {
  const letter = { to: 'bao', kind: 'love', title: ' Hi\nthere ', text: 'one\ntwo' };
  const received = next(clients.bao, 'mail:received');
  await sendOk(clients.anna, 'mail:send', letter);
  expect(await received).toEqual({ from: 'anna' });
  expect(await getGold('anna')).toBe(GOLD - POSTAGE.love);

  expect(await send(clients.chi, 'mail:send', letter)).toEqual({
    ok: false,
    reason: 'Love letters are only for the other sex',
  });
  expect(await getGold('chi')).toBe(GOLD);
  for (const change of [
    { to: 'nobody' },
    { to: 'anna' },
    { kind: 'gm' },
    { title: '' },
    { text: 'x'.repeat(257) },
  ]) {
    expect(await send(clients.anna, 'mail:send', { ...letter, ...change })).toMatchObject({
      ok: false,
    });
  }

  const [first] = await sendOk<TLetter[]>(clients.bao, 'mail:list');
  expect(first).toMatchObject({ from: 'anna', title: 'Hi there', text: 'one\ntwo', isRead: false });
  // Nobody touches the letters of others.
  await sendOk(clients.chi, 'mail:delete', first?.id);
  await sendOk(clients.bao, 'mail:read', first?.id);
  expect(await sendOk<TLetter[]>(clients.bao, 'mail:list')).toMatchObject([{ isRead: true }]);
  await sendOk(clients.bao, 'mail:delete', first?.id);
  expect(await sendOk(clients.bao, 'mail:list')).toEqual([]);

  await getUsers().update({ userName: 'chi' }, { gold: POSTAGE.normal - 1 });
  const poor = await send(clients.chi, 'mail:send', { ...letter, kind: 'normal' });
  expect(poor).toEqual({ ok: false, reason: 'Not enough gold' });
  await getUsers().update({ userName: 'chi' }, { gold: GOLD });
});

const finish = (soulBonuses = {}) =>
  ({
    winner: 1,
    soulBonuses,
    characters: [
      { id: ids.anna, team: 1 },
      { id: ids.bao, team: 1 },
      { id: ids.chi, team: 2 },
    ],
  }) as unknown as TMatchState;

it('makes soul mates of two who agree, who get and use points', async () => {
  const asked = next(clients.bao, 'proposal:received');
  await sendOk(clients.anna, 'mate:invite', 'bao');
  const proposal = await asked;
  expect(proposal).toEqual({ kind: 'mate', id: ids.anna, from: 'anna' });
  // Only whoever was asked can answer, and only once.
  const answer = { kind: 'mate', id: ids.anna, isAccepted: true };
  expect(await send(clients.chi, 'proposal:answer', answer)).toMatchObject({ ok: false });
  const changed = next(clients.anna, 'mate:changed');
  await sendOk(clients.bao, 'proposal:answer', answer);
  await changed;
  expect(await send(clients.bao, 'proposal:answer', answer)).toMatchObject({ ok: false });
  expect(await send(clients.bao, 'mate:invite', 'anna')).toMatchObject({ ok: false });

  const social = app.get(SocialGateway);
  await social.settle(finish());
  await social.settle(finish());
  const mates = await sendOk<TSoulMates>(clients.anna, 'mate:list');
  expect(mates).toMatchObject({ points: 200, mates: [{ name: 'bao', total: 200, week: 200 }] });
  expect(await sendOk<TSoulMates>(clients.chi, 'mate:list')).toMatchObject({ points: 0 });

  await sendOk(clients.anna, 'mate:bonus', { exp: true, gold: false });
  const room = {
    mode: 'item',
    players: [
      { id: ids.anna, team: 1 },
      { id: ids.bao, team: 1 },
      { id: ids.chi, team: 2 },
    ],
  } as unknown as Parameters<SoulMateService['findBonuses']>[0];
  const bonuses = await app.get(SoulMateService).findBonuses(room);
  expect(bonuses).toEqual({ [ids.anna]: { exp: true, gold: false } });
  await social.settle(finish(bonuses));
  // 200, less 100 for a team of two, and 100 for the match.
  expect(await sendOk<TSoulMates>(clients.anna, 'mate:list')).toMatchObject({ points: 200 });

  await sendOk(clients.bao, 'mate:remove', ids.anna);
  expect(await sendOk<TSoulMates>(clients.anna, 'mate:list')).toMatchObject({ mates: [] });
});

it('runs a guild from its first member to its last', async () => {
  const gold = await getGold('anna');
  await getUsers().update({ userName: 'chi' }, { exp: 0 });
  expect(await send(clients.anna, 'guild:create', 'a b')).toMatchObject({ ok: false });
  await sendOk(clients.anna, 'guild:create', 'ROYAL');
  expect(await getGold('anna')).toBe(gold - GUILD_PRICE);
  // For nothing, a second time or with a name that is taken.
  expect(await send(clients.anna, 'guild:create', 'Other')).toMatchObject({ ok: false });
  const taken = await send(clients.bao, 'guild:create', 'royal');
  expect(taken).toEqual({ ok: false, reason: 'Another guild has this name' });
  expect(await getGold('bao')).toBe(GOLD);

  for (const name of ['bao', 'chi'] as const) {
    const asked = next(clients[name], 'proposal:received');
    await sendOk(clients.anna, 'guild:invite', name);
    expect(await asked).toEqual({ kind: 'guild', id: ids.anna, from: 'anna', guild: 'ROYAL' });
    await sendOk(clients[name], 'proposal:answer', {
      kind: 'guild',
      id: ids.anna,
      isAccepted: true,
    });
  }
  expect(await sendOk<TPlayerInfo>(clients.chi, 'player:info', ids.bao)).toMatchObject({
    guild: 'ROYAL',
    medals: { damage: 0, kills: 0, assists: 0 },
  });

  const heard = next(clients.chi, 'chat:message');
  await sendOk(clients.bao, 'chat:guild', 'hello');
  expect(await heard).toMatchObject({ name: 'bao', text: 'hello', isGuild: true });

  // A member may do nothing to others.
  expect(await send(clients.bao, 'guild:remove', ids.chi)).toMatchObject({ ok: false });
  expect(await send(clients.bao, 'guild:notice', 'mine')).toMatchObject({ ok: false });
  expect(await send(clients.bao, 'guild:role', { id: ids.bao, role: 'master' })).toMatchObject({
    ok: false,
  });
  await sendOk(clients.anna, 'guild:role', { id: ids.bao, role: 'vice' });
  await sendOk(clients.bao, 'guild:notice', 'Play at 8');
  expect(await send(clients.bao, 'guild:remove', ids.anna)).toMatchObject({ ok: false });

  await app.get(SocialGateway).settle(finish());
  const guild = await sendOk<TGuild>(clients.chi, 'guild:get');
  expect(guild).toMatchObject({ name: 'ROYAL', notice: 'Play at 8', points: 5, rank: 1 });
  expect(guild.members.map(({ name, role, place }) => [name, role, place])).toEqual([
    ['anna', 'master', 'lobby'],
    ['bao', 'vice', 'lobby'],
    ['chi', 'member', 'lobby'],
  ]);

  await sendOk(clients.bao, 'guild:remove', ids.chi);
  expect(await sendOk(clients.chi, 'guild:get')).toBeNull();
  expect(await send(clients.anna, 'guild:remove', ids.anna)).toMatchObject({ ok: false });
  await sendOk(clients.anna, 'guild:role', { id: ids.bao, role: 'master' });
  await sendOk(clients.anna, 'guild:remove', ids.anna);
  expect(await send(clients.anna, 'guild:create', 'Again')).toMatchObject({
    reason: 'Whoever leaves a guild may not join one for 3 days',
  });
  await sendOk(clients.bao, 'guild:remove', ids.bao);
  expect(await sendOk(clients.bao, 'guild:get')).toBeNull();
});
