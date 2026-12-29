import { mkdtemp, writeFile } from 'node:fs/promises';
import { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { NestExpressApplication } from '@nestjs/platform-express';
import { getRepositoryToken } from '@nestjs/typeorm';
import {
  ABILITY,
  JEWELRY,
  PART,
  RUBY_ID,
  type TBingoCatalog,
  type TEquipment,
  type TLiveMatch,
  type TOutfit,
  type TReply,
  type TRoom,
} from '@taan/game';
import { io } from 'socket.io-client';
import request from 'supertest';
import { Repository } from 'typeorm';
import { afterAll, beforeAll, expect, it } from 'vitest';

import { UserEntity } from '@/modules/user/domains/entities/user.entity';
import { OwnedItemEntity } from '@/modules/wardrobe/domains/entities/owned-item.entity';

import { createApp } from './create-app';

const make = (id: number, rest: Partial<TOutfit> = {}): TOutfit => ({
  id,
  name: `Item ${id}`,
  type: PART.hat,
  sex: 0,
  types: [PART.hat],
  level: 1,
  price: 100,
  ...rest,
});

const RING = 21;
const NECKLACE = 22;
const GEM = 31;
const HEALTH = { type: ABILITY.health, value: 30 };
const EQUIPMENT: TEquipment = {
  texts: {},
  grades: {},
  jewelry: [
    {
      id: RING,
      name: 'Ring',
      type: JEWELRY.ring,
      level: 1,
      abilities: [[{ type: HEALTH.type, from: HEALTH.value, to: HEALTH.value }]],
    },
    {
      id: NECKLACE,
      name: 'Necklace',
      type: JEWELRY.necklace,
      level: 1,
      price: 100,
      rubies: 2,
      abilities: [[{ type: ABILITY.necklace, from: 1, to: 1 }]],
    },
  ],
};
const gem = { kind: 'gem', itemId: GEM } as const;
const card = { name: 'Card', about: '', level: 1, price: 100, size: 3, lines: 1, sex: 0 } as const;
const BINGO: TBingoCatalog = {
  gems: [
    { id: GEM, name: 'Gem', level: 1, price: 10 },
    { id: RUBY_ID, name: 'Ruby', level: 1 },
  ],
  cards: [
    {
      ...card,
      id: 1,
      cells: Array.from({ length: 9 }, () => gem),
      rewards: [{ itemId: RING, weight: 1, count: 1 }],
    },
    {
      ...card,
      id: 2,
      cells: Array.from({ length: 9 }, (_, index) =>
        index === 8 ? { kind: 'ring', itemId: RING } : gem,
      ),
      rewards: [{ itemId: RUBY_ID, weight: 1, count: 4 }],
    },
  ],
};

const NOTHING_ELSE = { worn: [], dyes: {}, expires: {}, jewelry: [] };

let app: NestExpressApplication;
let users: Repository<UserEntity>;
let cookie = '';
let userId = '';

const get = (path: string) => request(app.getHttpServer()).get(`/api/v1/${path}`);
const post = (path: string, body: object, as = cookie) =>
  request(app.getHttpServer()).post(`/api/v1/${path}`).set('Cookie', as).send(body);
const buy = (itemId: unknown) => post('shop/purchases', { itemId });
const wear = (itemId: number, isWorn: boolean) => post('wardrobe/wear', { itemId, isWorn });
const dataOf = (response: request.Response): unknown =>
  (response.body as { result: { data: unknown } }).result.data;

const setGold = (gold: number) => users.update({ id: userId }, { gold });
const getGold = async () => (await users.findOneByOrFail({ id: userId })).gold;
const getWardrobe = async () => dataOf(await get('wardrobe').set('Cookie', cookie).expect(200));

beforeAll(async () => {
  const file = join(await mkdtemp(join(tmpdir(), 'taan-')), 'index.json');
  const items = [
    make(1),
    make(2),
    make(3, { type: PART.glasses }),
    make(4, { level: 5 }),
    make(5, { price: undefined }),
    make(6, { sex: 1, type: PART.clothes }),
    make(7, { sex: 2, type: PART.clothes }),
    make(8, { type: PART.ear, dyes: [1, 1] }),
    make(9, { isSilver: true, price: 30, rubies: 1 }),
    make(10, { type: PART.back, terms: [{ days: 7, price: 10 }], dyes: [1] }),
  ];
  await writeFile(file, JSON.stringify(items));
  await writeFile(join(dirname(file), 'equipment.json'), JSON.stringify(EQUIPMENT));
  await writeFile(join(dirname(file), 'bingo.json'), JSON.stringify(BINGO));
  const dyes = [1, 2].map((id) => ({ id, name: `Dye ${id}`, tab: 1, palette: '' }));
  await writeFile(join(dirname(file), 'dyes.json'), JSON.stringify(dyes));
  process.env.OUTFITS_FILE = file;
  app = await createApp();
  await app.listen(0);
  users = app.get(getRepositoryToken(UserEntity));
  const response = await post('auth/login', { userName: 'shopper', password: 'correct horse' });
  cookie = response.get('Set-Cookie')?.[0] ?? '';
  userId = (dataOf(response) as { id: string }).id;
  await users.update({ id: userId }, { name: 'Shopper', sex: 1 });
});

afterAll(async () => {
  delete process.env.OUTFITS_FILE;
  await app.close();
});

it('lists what is for sale, and nothing owned at first', async () => {
  const offers = dataOf(await get('shop').expect(200)) as TOutfit[];
  expect(offers.map(({ id }) => id)).toEqual([1, 2, 3, 4, 6, 7, 8, 9, 10]);
  expect(await getWardrobe()).toEqual({ owned: [], ...NOTHING_ELSE });
});

it('takes the gold once for an item, and never sells it twice', async () => {
  await setGold(250);
  expect(dataOf(await buy(1).expect(201))).toEqual({ owned: [1], ...NOTHING_ELSE });
  expect(await getGold()).toBe(150);
  await buy(1).expect(409);
  expect(await getGold()).toBe(150);
});

it('refuses what costs more than there is', async () => {
  await setGold(99);
  await buy(2).expect(403);
  expect(await getGold()).toBe(99);
  expect(await getWardrobe()).toEqual({ owned: [1], ...NOTHING_ELSE });
});

it('spends gold for one item only when several are bought at the same time', async () => {
  await setGold(150);
  const same = [2, 2, 2, 3, 3];
  const statuses = (await Promise.all(same.map((id) => buy(id)))).map(({ status }) => status);
  expect(statuses.filter((status) => status === 201)).toHaveLength(1);
  expect(await getGold()).toBe(50);
  expect((await getWardrobe()) as object).toMatchObject({ owned: { length: 2 } });
});

it('refuses items for others, for later, or not for sale, and bad ids', async () => {
  await setGold(10_000);
  await buy(4).expect(403);
  await buy(5).expect(404);
  await buy(999).expect(404);
  await buy(7).expect(403);
  await buy('1; DROP TABLE users').expect(400);
  await post('shop/purchases', { itemId: 1, price: 0 }).expect(400);
  await post('shop/purchases', { itemId: 1 }, '').expect(401);
  expect(await getGold()).toBe(10_000);
});

it('wears one item of each type, and only what is owned', async () => {
  await setGold(1000);
  for (const id of [2, 3]) await buy(id);
  await wear(1, true).expect(200);
  await wear(3, true).expect(200);
  // Both are hats.
  const { worn } = dataOf(await wear(2, true).expect(200)) as { worn: number[] };
  expect([...worn].sort()).toEqual([2, 3]);
  expect(dataOf(await wear(3, false).expect(200))).toMatchObject({ worn: [2] });
  await wear(4, true).expect(404);
  await post('wardrobe/wear', { itemId: 1, isWorn: true }, '').expect(401);
});

type TBingo = {
  cards: { id: number; cardId: number; filled: number[] }[];
  gems: { itemId: number; count: number }[];
};
type TJewelry = { id: number; itemId: number; isWorn: boolean }[];
const getBingo = async () => dataOf(await get('bingo').set('Cookie', cookie).expect(200)) as TBingo;
const getJewelry = async () => ((await getWardrobe()) as { jewelry: TJewelry }).jewelry;
const fill = (id: number | undefined, cell: number, jewelryId?: number) =>
  post(`bingo/cards/${id}/cells`, { cell, jewelryId });

it('sells a necklace once, with the rubies that come with it', async () => {
  await setGold(1000);
  await post('shop/jewelry', { itemId: NECKLACE }).expect(201);
  await post('shop/jewelry', { itemId: NECKLACE }).expect(409);
  // Rings are only won.
  await post('shop/jewelry', { itemId: RING }).expect(404);
  expect(await getGold()).toBe(900);
  expect((await getBingo()).gems).toEqual([{ itemId: RUBY_ID, count: 2 }]);
});

it('gives a ring for a line of gems, and takes it for the next card', async () => {
  await setGold(1000);
  await post('bingo/gems', { itemId: GEM, count: 0 }).expect(400);
  await post('bingo/gems', { itemId: RUBY_ID, count: 1 }).expect(404);
  await post('bingo/gems', { itemId: GEM, count: 5 }).expect(201);
  await post('bingo/cards', { cardId: 1 }).expect(201);
  await post('bingo/cards', { cardId: 2 }).expect(201);
  expect(await getGold()).toBe(750);
  const [first, second] = (await getBingo()).cards;

  await post(`bingo/cards/${first?.id}/reward`, {}).expect(403);
  // The same cell five times at once takes one gem.
  const statuses = await Promise.all([0, 0, 0, 0, 0].map((cell) => fill(first?.id, cell)));
  expect(statuses.filter(({ status }) => status === 200)).toHaveLength(1);
  await fill(first?.id, 9).expect(400);
  for (const cell of [1, 2]) await fill(first?.id, cell).expect(200);
  expect((await getBingo()).gems).toContainEqual({ itemId: GEM, count: 2 });

  // Both ask for the same reward: one gets it.
  const claims = await Promise.all([1, 2].map(() => post(`bingo/cards/${first?.id}/reward`, {})));
  expect(claims.map(({ status }) => status).sort()).toEqual([200, 404]);
  const [ring] = (await getJewelry()).filter(({ itemId }) => itemId === RING);
  expect(ring).toMatchObject({ abilities: [HEALTH], isWorn: false });

  await post(`wardrobe/jewelry/${ring?.id}/wear`, { isWorn: true }).expect(200);
  await fill(second?.id, 8, ring?.id).expect(403);
  await post(`wardrobe/jewelry/${ring?.id}/wear`, { isWorn: false }).expect(200);
  await fill(second?.id, 8).expect(403);
  await fill(second?.id, 8, ring?.id).expect(200);
  expect((await getJewelry()).map(({ itemId }) => itemId)).toEqual([NECKLACE]);
  for (const cell of [6, 7]) await fill(second?.id, cell).expect(200);
  await post(`bingo/cards/${second?.id}/reward`, {}).expect(200);
  expect(await getBingo()).toEqual({ cards: [], gems: [{ itemId: RUBY_ID, count: 6 }] });
});

it('holds ten cards, deletes them, and leaves those of others alone', async () => {
  await setGold(10_000);
  for (let index = 0; index < 10; index++) await post('bingo/cards', { cardId: 1 }).expect(201);
  await post('bingo/cards', { cardId: 1 }).expect(409);
  const [first] = (await getBingo()).cards;
  const other = await post('auth/login', { userName: 'thief', password: 'correct horse' });
  const thief = other.get('Set-Cookie')?.[0] ?? '';
  await post(`bingo/cards/${first?.id}/cells`, { cell: 0 }, thief).expect(403);
  await post(`bingo/cards/${first?.id}/reward`, {}, thief).expect(404);
  const remove = (as: string) =>
    request(app.getHttpServer()).delete(`/api/v1/bingo/cards/${first?.id}`).set('Cookie', as);
  await remove(thief).expect(404);
  await remove(cookie).expect(200);
  expect((await getBingo()).cards).toHaveLength(9);
  await get('bingo').expect(401);
});

it('changes gold into silver, and takes silver for what costs it', async () => {
  const exchange = (silver: unknown) => post('shop/silver', { silver });
  await setGold(1000);
  for (const silver of [0, -1, 1.5, '5', 1e12]) await exchange(silver).expect(400);
  await exchange(101).expect(403);
  await post('shop/silver', { silver: 1 }, '').expect(401);
  expect(dataOf(await exchange(20).expect(201))).toMatchObject({ gold: 800, silver: 20 });

  // The gold does not help.
  await buy(9).expect(403);
  // Two at once never spend the same gold.
  await setGold(100);
  const both = await Promise.all([exchange(10), exchange(10)]);
  expect(both.map(({ status }) => status).sort()).toEqual([201, 403]);
  await buy(9).expect(201);
  expect(await users.findOneByOrFail({ id: userId })).toMatchObject({ gold: 0, silver: 0 });
});

it('gives clothes and jewelry to another player, once and only if they fit', async () => {
  const login = await post('auth/login', { userName: 'receiver', password: 'correct horse' });
  const receiver = login.get('Set-Cookie')?.[0] ?? '';
  await users.update({ userName: 'receiver' }, { name: 'Receiver', sex: 2 });
  const give = (itemId: number, to = 'receiver', dyes?: number[]) =>
    post('shop/gifts', { itemId, to, dyes });
  await setGold(350);
  await give(8, 'nobody').expect(404);
  await give(8, 'Shopper').expect(400);
  await give(6).expect(403);
  await give(GEM).expect(404);
  await give(8, 'receiver', [1, 9]).expect(400);
  expect(await getGold()).toBe(350);

  await give(7).expect(201);
  expect(dataOf(await give(8, 'Receiver', [2, 1]).expect(201))).toMatchObject({ gold: 150 });
  // Not even in other colors: that would change theirs.
  await give(8).expect(409);
  await give(NECKLACE).expect(201);
  await give(NECKLACE).expect(409);
  expect(await getGold()).toBe(50);
  expect(dataOf(await get('wardrobe').set('Cookie', receiver).expect(200))).toMatchObject({
    owned: [7, 8],
    worn: [],
    dyes: { 8: [2, 1] },
    jewelry: [{ itemId: NECKLACE, isWorn: false }],
  });
});

it('sells the colors that an item comes in, and again for those who want other ones', async () => {
  const dye = (dyes?: unknown) => post('shop/purchases', { itemId: 8, dyes });
  await setGold(350);
  for (const dyes of [[1], [1, 3], [1, 1, 1], ['1', 1], 'red']) await dye(dyes).expect(400);
  await post('shop/purchases', { itemId: 3, dyes: [1] }).expect(400);
  expect(await getGold()).toBe(350);

  expect(dataOf(await dye([1, 2]).expect(201))).toMatchObject({ dyes: { 8: [1, 2] } });
  await dye([1, 2]).expect(409);
  expect(await getGold()).toBe(250);
  expect(dataOf(await dye([2, 2]).expect(201))).toMatchObject({ dyes: { 8: [2, 2] } });
  // Its own colors again, which need no list.
  const { dyes } = dataOf(await dye().expect(201)) as { dyes: object };
  expect(dyes).toEqual({});
  await dye([1, 1]).expect(409);
  await setGold(100);
  await dye([1, 2]).expect(201);
  expect(await getGold()).toBe(0);
});

it('sells for some days, adds more to them, and takes away what has run out', async () => {
  const CAPE = 10;
  const order = (days?: unknown, dyes?: number[]) =>
    post('shop/purchases', { itemId: CAPE, days, dyes });
  const items = app.get<Repository<OwnedItemEntity>>(getRepositoryToken(OwnedItemEntity));
  const place = { userId, itemId: CAPE };
  const getDaysLeft = async () => {
    const { expiresAt } = await items.findOneByOrFail(place);
    return expiresAt && Math.round((expiresAt.getTime() - Date.now()) / 86_400_000);
  };
  await setGold(240);
  for (const days of [0, -7, 1.5, '7']) await order(days).expect(400);
  await order(30).expect(404);
  // Two at once: neither loses its days.
  const both = await Promise.all([order(7), order(7)]);
  expect(both.map(({ status }) => status)).toEqual([201, 201]);
  expect(await getDaysLeft()).toBe(14);
  // Other colors come with more days too.
  expect(dataOf(await order(7, [2]).expect(201))).toMatchObject({ dyes: { [CAPE]: [2] } });
  expect(await getDaysLeft()).toBe(21);
  expect(await getGold()).toBe(210);

  await wear(CAPE, true).expect(200);
  await items.update(place, { expiresAt: new Date(Date.now() - 1000) });
  const { owned, worn } = (await getWardrobe()) as { owned: number[]; worn: number[] };
  expect([...owned, ...worn]).not.toContain(CAPE);
  await wear(CAPE, true).expect(404);

  // Bought again, then for good: after that there is nothing left to buy but colors.
  await order(7).expect(201);
  expect(await getDaysLeft()).toBe(7);
  await order().expect(201);
  expect(await getDaysLeft()).toBeNull();
  await order(7).expect(409);
  await order(7, [2]).expect(409);
  await order().expect(409);
  expect(await getGold()).toBe(100);
});

it('gives more days of what someone has, in the colors it has', async () => {
  const receiver = await users.findOneByOrFail({ userName: 'receiver' });
  const items = app.get<Repository<OwnedItemEntity>>(getRepositoryToken(OwnedItemEntity));
  const give = (days?: number, dyes?: number[]) =>
    post('shop/gifts', { to: 'Receiver', itemId: 10, days, dyes });
  await setGold(100);
  await give(7, [2]).expect(201);
  await give(7).expect(201);
  const cape = await items.findOneByOrFail({ userId: receiver.id, itemId: 10 });
  expect(cape.dyes).toEqual([2]);
  expect(cape.expiresAt?.getTime()).toBeGreaterThan(Date.now() + 13 * 86_400_000);
  expect(await getGold()).toBe(80);
});

it('shows the room and the match what a player wears', async () => {
  const { port } = app.getHttpServer().address() as AddressInfo;
  const client = io(`http://localhost:${port}`, {
    reconnection: false,
    extraHeaders: { cookie, origin: 'http://localhost:3000' },
  });
  const send = (...message: [string, unknown?]) =>
    client.timeout(5000).emitWithAck(...message) as Promise<TReply<TRoom>>;
  const next = <T>(event: string) => new Promise<T>((resolve) => client.once(event, resolve));
  try {
    await next('connect');
    const creation = { name: 'Dressed', mapId: 'jungle', mode: 'item' };
    expect(await send('room:create', creation)).toMatchObject({
      data: { players: [{ outfit: [2] }] },
    });

    const changed = next<TRoom>('room:changed');
    await wear(1, true).expect(200);
    expect((await changed).players[0]?.outfit).toEqual([1]);

    const dyed = next<TRoom>('room:changed');
    await wear(8, true).expect(200);
    expect((await dyed).players[0]).toMatchObject({ outfit: [1, 8], dyes: { 8: [1, 2] } });

    const [necklace] = await getJewelry();
    await post(`wardrobe/jewelry/${necklace?.id}/wear`, { isWorn: true }).expect(200);
    await send('room:update', { addBot: 7 });
    const started = next<TLiveMatch>('match:started');
    expect(await send('room:start')).toMatchObject({ ok: true });
    const { characters } = (await started).state;
    expect(characters.find(({ id }) => id === userId)).toMatchObject({
      outfit: [1, 8],
      dyes: { 8: [1, 2] },
      sex: 1,
      abilities: [{ type: ABILITY.necklace, value: 1 }],
    });
  } finally {
    client.disconnect();
  }
});

it('makes one character for each account, with free clothes and a name of its own', async () => {
  const signIn = async (userName: string) => {
    const response = await post('auth/login', { userName, password: 'correct horse' });
    return response.get('Set-Cookie')?.[0] ?? '';
  };
  const [first, second] = [await signIn('login_1'), await signIn('login_2')];
  const make = (as: string, change: object = {}) =>
    post('character', { name: 'Hoàng', sex: 2, outfit: [1, 3, 7], ...change }, as);
  const { port } = app.getHttpServer().address() as AddressInfo;
  const client = io(`http://localhost:${port}`, {
    reconnection: false,
    extraHeaders: { cookie: first, origin: 'http://localhost:3000' },
  });
  // Nobody plays without one.
  await new Promise((resolve) => client.once('connect_error', resolve));

  await make('').expect(401);
  for (const name of ['a', 'a b', 'thirteen_char', '\u3164\u3164', 'Ноаng', 7]) {
    await make(first, { name }).expect(400);
  }
  await make(first, { sex: 3 }).expect(400);
  await make(first, { outfit: [1, 1] }).expect(400);
  // Two hats, clothes for men, and what is not for sale.
  await make(first, { outfit: [1, 2] }).expect(400);
  await make(first, { outfit: [1], spare: [2] }).expect(400);
  await make(first, { outfit: [6] }).expect(403);
  await make(first, { outfit: [], spare: [6] }).expect(403);
  await make(first, { outfit: [5] }).expect(404);

  // Sent twice at once, it is made once.
  const answers = await Promise.all([make(first), make(first)]);
  expect(answers.map(({ status }) => status).sort()).toEqual([201, 409]);
  const made = answers.find(({ status }) => status === 201);
  expect(made && dataOf(made)).toMatchObject({
    userName: 'login_1',
    name: 'Hoàng',
    sex: 2,
    gold: 0,
    silver: 0,
  });
  const wardrobe = dataOf(await get('wardrobe').set('Cookie', first)) as { worn: number[] };
  expect([...wardrobe.worn].sort()).toEqual([1, 3, 7]);

  // The same name in other letters, or with its accents apart.
  await make(second, { name: 'HOÀNG' }).expect(409);
  await make(second, { name: 'Hoàng'.normalize('NFD') }).expect(409);
  // What was taken off waits in the bag.
  await make(second, { name: 'login_1', outfit: [3], spare: [1] }).expect(201);
  const bag = dataOf(await get('wardrobe').set('Cookie', second)) as Record<string, number[]>;
  expect(bag.owned?.sort()).toEqual([1, 3]);
  expect(bag.worn).toEqual([3]);
});
