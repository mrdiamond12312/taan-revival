import { AddressInfo } from 'node:net';

import { NestExpressApplication } from '@nestjs/platform-express';
import { getRepositoryToken } from '@nestjs/typeorm';
import {
  CAPTAIN_TIME,
  CARD_TIME,
  CHARGE_PAUSE,
  followMatch,
  getReward,
  getUpgrade,
  INTRO,
  MAX_EXP,
  RANDOM_MAP,
  TClientMessages,
  TFriends,
  TLiveMatch,
  TLobbyPlayer,
  TMatchChange,
  TMatchState,
  TReply,
  TRoom,
  TRoomInfo,
  TRoomSummary,
  TServerMessages,
  TURN_DURATION,
} from '@taan/game';
import { io, Socket } from 'socket.io-client';
import request from 'supertest';
import { Repository } from 'typeorm';
import { afterAll, afterEach, beforeAll, expect, it, vi } from 'vitest';

import { MatchEntity } from '@/modules/match/domains/entities/match.entity';
import { ABSENCE_LIMIT, ROOM_ABSENCE_LIMIT } from '@/modules/match/gateways/match.gateway';
import { MatchRepository } from '@/modules/match/repositories/match.repository';
import { BOT_DELAY, LOADING_LIMIT } from '@/modules/match/services/match.service';
import { ResultCardService } from '@/modules/match/services/result-card.service';
import { MapService } from '@/modules/room/services/map.service';
import { CHAT_LIMIT } from '@/modules/social/services/chat-limit.service';
import { UserEntity } from '@/modules/user/domains/entities/user.entity';
import { UserService } from '@/modules/user/services/user.service';

import { createApp } from './create-app';

type TClient = Socket<TServerMessages, TClientMessages>;

/** Before the first turn of two. */
const INTRO_TIME = 2 * INTRO.each;
const ORIGIN = 'http://localhost:3000';

let app: NestExpressApplication;
const cookies: Record<string, string> = {};
const clients: TClient[] = [];
/** What each client has made of the updates of its match. */
const matches = new Map<TClient, TLiveMatch>();

const open = (cookie: string, origin = ORIGIN): TClient => {
  const { port } = app.getHttpServer().address() as AddressInfo;
  const client: TClient = io(`http://localhost:${port}`, {
    forceNew: true,
    reconnection: false,
    extraHeaders: { cookie, origin },
  });
  clients.push(client);
  client.on('match:started', (match) => matches.set(client, match));
  client.on('match:events', ({ since, version, change, turnEndsIn, isLoading }) => {
    const match = matches.get(client);
    const next = followMatch(match, { since, version, change });
    if (match && next) matches.set(client, { ...match, ...next, turnEndsIn, isLoading });
  });
  return client;
};

const connect = async (name: string): Promise<TClient> => {
  const client = open(cookies[name] ?? '');
  await new Promise<void>((resolve, reject) => {
    client.on('connect', resolve);
    client.on('connect_error', reject);
  });
  return client;
};

/** Sends anything at all, as a hostile client could. */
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

/** The next update, and the match it leads to. */
const nextUpdate = async (client: TClient): Promise<TLiveMatch & Pick<TMatchChange, 'events'>> => {
  const { version, events } = await next(client, 'match:events');
  const match = matches.get(client);
  if (match?.version !== version) throw new Error('An update was missed');
  return { ...match, events };
};

/** The last timer set for this long, to run instead of waiting for it. */
const findLastTimer = (isWanted: (wait: number) => boolean): (() => void) => {
  const call = vi
    .mocked(setTimeout)
    .mock.calls.filter(([, ms]) => ms !== undefined && isWanted(ms))
    .at(-1);
  if (!call) throw new Error('No such timer');
  return call[0];
};
const runLastTimer = (isWanted: (wait: number) => boolean): void => {
  findLastTimer(isWanted)();
};
const runTimer = (wait: number): void => {
  runLastTimer((ms) => ms === wait);
};

/** Everyone has loaded the match: what it begins with. */
const finishLoading = async (...players: [TClient, ...TClient[]]): Promise<TLiveMatch> => {
  const began = nextUpdate(players[0]);
  for (const player of players) await sendOk(player, 'match:loaded');
  return began;
};

const startMatch = async (): Promise<{ host: TClient; guest: TClient; state: TMatchState }> => {
  const [host, guest] = await Promise.all([connect('host'), connect('guest')]);
  const listed = next(guest, 'room:listed');
  const room = await sendOk<TRoom>(host, 'room:create', {
    name: ' Duel ',
    mapId: 'jungle',
    mode: 'notem',
  });
  expect(room).toMatchObject({ name: 'Duel', isPlaying: false });
  // Without what only those in the room need.
  const { id, mode, mapId } = room;
  expect(await listed).toEqual({
    id,
    room: { id, name: 'Duel', mode, mapId, isPlaying: false, players: ['host'], capacity: 8 },
  });

  const joined = await sendOk<TRoom>(guest, 'room:join', { roomId: room.id });
  expect(joined.players.map(({ name, team }) => [name, team])).toEqual([
    ['host', 1],
    ['guest', 2],
  ]);
  expect(await send(guest, 'room:update', { mapId: 'maple' })).toMatchObject({ ok: false });
  expect(await send(host, 'room:update', { mapId: '../maple' })).toMatchObject({ ok: false });
  expect(await sendOk(host, 'room:update', { mapId: 'maple' })).toMatchObject({ mapId: 'maple' });
  expect(await send(host, 'room:update', { mode: 'mission' })).toMatchObject({ ok: false });
  expect(await send(guest, 'room:update', { mode: 'item' })).toMatchObject({ ok: false });
  await sendOk(host, 'room:update', { mapId: 'jungle', mode: 'item' });
  expect(await send(host, 'room:start')).toEqual({ ok: false, reason: 'Not everyone is ready' });
  await sendOk(guest, 'room:update', { isReady: true });
  expect(await send(guest, 'room:start')).toMatchObject({ ok: false });

  const started = [next(host, 'match:started'), next(guest, 'match:started')] as const;
  await sendOk(host, 'room:start');
  const [{ isLoading }] = await Promise.all(started);
  expect(isLoading).toBe(true);
  const { state, turnEndsIn } = await finishLoading(host, guest);
  expect(turnEndsIn).toBeGreaterThan(TURN_DURATION + INTRO_TIME - 1000);
  expect(turnEndsIn).toBeLessThanOrEqual(TURN_DURATION + INTRO_TIME);
  return { host, guest, state };
};

beforeAll(async () => {
  app = await createApp();
  await app.listen(0);
  for (const userName of ['host', 'guest']) {
    const response = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ userName, password: 'correct horse' })
      .expect(200);
    cookies[userName] = response.get('Set-Cookie')?.[0]?.split(';')[0] ?? '';
    const users = app.get<Repository<UserEntity>>(getRepositoryToken(UserEntity));
    await users.update({ userName }, { name: userName, sex: 1 });
  }
});

afterEach(async () => {
  for (const client of clients.splice(0)) {
    if (client.connected) await send(client, 'room:leave');
    client.disconnect();
  }
  vi.restoreAllMocks();
});

afterAll(() => app.close());

it('plays a match until someone leaves, and saves it', async () => {
  const users = app.get<Repository<UserEntity>>(getRepositoryToken(UserEntity));
  await users.update({ userName: 'host' }, { exp: MAX_EXP });
  const { host, guest, state } = await startMatch();
  const hostId = state.characters.find(({ name }) => name === 'host')?.id;
  const [active, waiting] = state.activeId === hostId ? [host, guest] : [guest, host];
  const shooter = state.characters.find(({ id }) => id === state.activeId);
  if (!shooter) throw new Error('Nobody plays');
  const shot = { type: 'shoot', facing: 1, angle: 40 + shooter.slope, power: 0.5 };

  expect(await send(waiting, 'match:action', shot)).toEqual({
    ok: false,
    reason: 'It is not your turn',
  });
  const seen = [nextUpdate(host), nextUpdate(guest)] as const;
  await sendOk(active, 'match:action', shot);
  const [body, sameBody] = await Promise.all(seen);
  expect(body).toEqual(sameBody);
  expect(body.events.map(({ type }) => type)).toContain('missile');
  expect(body.state.activeId).not.toBe(state.activeId);
  const turnAt = body.events.find(({ type }) => type === 'turn')?.at ?? 0;
  expect(turnAt).toBeGreaterThan(0);
  // An explosion takes a while to be over, if the shot did not leave the map.
  const playback = turnAt + (body.events.some(({ type }) => type === 'explode') ? 1200 : 0);
  expect(body.turnEndsIn).toBeGreaterThan(TURN_DURATION + playback - 1000);
  expect(body.turnEndsIn).toBeLessThanOrEqual(TURN_DURATION + playback);

  const ended = nextUpdate(guest);
  const paid = next(guest, 'profile:changed');
  await sendOk(host, 'room:leave');
  const { state: last } = await ended;
  expect(last.winner).toBe(2);
  const reward = getReward(last, last.characters.find(({ id }) => id !== hostId)?.id ?? '');
  expect(reward.gold).toBe(400);
  expect(await paid).toEqual(reward);
  const profileOf = async (name: string) => {
    const reply = await request(app.getHttpServer())
      .get('/api/v1/auth/profile')
      .set('Cookie', cookies[name] ?? '');
    return (reply.body as { result: { data: unknown } }).result.data;
  };
  expect(await profileOf('guest')).toMatchObject(reward);
  // Someone of level 109 who leaves pays for the loss: 109 x 10.8 x 10 x .55.
  expect(await profileOf('host')).toMatchObject({ exp: MAX_EXP - 6475, gold: 0 });
  await users.update({ userName: 'host' }, { exp: 0 });

  const { room, match } = await sendOk<{ room: TRoom; match: null }>(guest, 'session:resume');
  expect(match).toBeNull();
  expect(room).toMatchObject({ isPlaying: false, hostId: room.players[0]?.id });
  expect(room.players.map(({ name }) => name)).toEqual(['guest']);

  const matches = app.get<Repository<MatchEntity>>(getRepositoryToken(MatchEntity));
  await vi.waitFor(async () => {
    const [saved] = await matches.find();
    expect(saved).toMatchObject({ mode: 'item', mapId: 'jungle', winner: '2' });
    expect(saved?.players).toHaveLength(2);
    expect(saved?.endedAt.getTime()).toBeGreaterThan(saved?.startedAt.getTime() ?? Infinity);
  });

  await sendOk(guest, 'room:leave');
  expect(await sendOk(guest, 'room:list')).toEqual([]);
});

it('pays two matches that end at once, and nobody beyond the last level', async () => {
  const [host, guest] = await Promise.all(
    ['pay_1', 'pay_2'].map((userName) =>
      app.get(UserService).findOrCreate(userName, 'correct horse'),
    ),
  );
  if (!host || !guest) throw new Error('No users');
  const createRecord = () => ({
    mode: 'item' as const,
    mapId: 'jungle',
    winner: '1',
    players: [],
    startedAt: new Date(),
    endedAt: new Date(),
  });
  const repository = app.get(MatchRepository);
  const pay = (exp: number) =>
    repository.create(createRecord(), new Map([[host.id, { exp, gold: 7 }]]));
  await Promise.all([pay(100), pay(200)]);
  expect(await pay(0)).toEqual([{ id: host.id, exp: 300, gold: 21 }]);
  expect(await pay(MAX_EXP)).toEqual([{ id: host.id, exp: MAX_EXP, gold: 28 }]);
  expect(await app.get(UserService).findById(guest.id)).toMatchObject({ exp: 0, gold: 0 });
});

it('gives each turn the time the host chose', async () => {
  const [host, guest] = await Promise.all([connect('host'), connect('guest')]);
  const { id: roomId } = await sendOk<TRoom>(host, 'room:create', {
    name: 'Quick',
    mapId: 'jungle',
    mode: 'item',
  });
  await sendOk(guest, 'room:join', { roomId });
  expect(await send(guest, 'room:update', { turnTime: 7000 })).toMatchObject({ ok: false });
  expect(await send(host, 'room:update', { turnTime: 1 })).toMatchObject({ ok: false });
  expect(await sendOk(host, 'room:update', { turnTime: 7000 })).toMatchObject({ turnTime: 7000 });
  await sendOk(guest, 'room:update', { isReady: true });
  const started = next(host, 'match:started');
  await sendOk(host, 'room:start');
  await started;
  const { turnEndsIn } = await finishLoading(host, guest);
  expect(turnEndsIn).toBeGreaterThan(6000 + INTRO_TIME);
  expect(turnEndsIn).toBeLessThanOrEqual(7000 + INTRO_TIME);
});

it.each(['leaves', 'takes too long'])(
  'begins without someone who %s while loading',
  async (what) => {
    vi.spyOn(globalThis, 'setTimeout');
    const [host, guest] = await Promise.all([connect('host'), connect('guest')]);
    const { id: roomId } = await sendOk<TRoom>(host, 'room:create', {
      name: 'Slow',
      mapId: 'jungle',
      mode: 'item',
    });
    await sendOk(guest, 'room:join', { roomId });
    await sendOk(host, 'room:update', { addBot: 7 });
    await sendOk(guest, 'room:update', { isReady: true });
    const started = next(host, 'match:started');
    await sendOk(host, 'room:start');
    const { room } = await sendOk<{ room: TRoom }>(host, 'session:resume');
    const [hostId = '', guestId = ''] = room.players.map(({ id }) => id);
    // The bot is not in it: it has nothing to load.
    expect(await started).toMatchObject({
      isLoading: true,
      turnEndsIn: 0,
      loading: { [hostId]: 0, [guestId]: 0 },
    });
    const progress = next(host, 'match:progress');
    await sendOk(guest, 'match:progress', 40);
    expect(await progress).toEqual({ id: guestId, percent: 40 });
    expect(await send(guest, 'match:progress', 101)).toMatchObject({ ok: false });

    const finished = next(guest, 'match:progress');
    await sendOk(host, 'match:loaded');
    expect(await finished).toEqual({ id: hostId, percent: null });
    await sendOk(host, 'match:loaded');
    const reason = 'Not everyone has loaded the match yet';
    expect(await send(host, 'match:action', { type: 'pass' })).toEqual({ ok: false, reason });
    expect(await send(guest, 'match:charge', true)).toEqual({ ok: false, reason });
    const resumed = await sendOk<{ match: TLiveMatch }>(host, 'session:resume');
    expect(resumed.match.isLoading).toBe(true);

    const began = new Promise<TLiveMatch>((resolve) => {
      host.on('match:events', ({ isLoading }) => {
        const match = matches.get(host);
        if (match && !isLoading) resolve(match);
      });
    });
    if (what === 'leaves') await sendOk(guest, 'room:leave');
    else runTimer(LOADING_LIMIT);
    expect((await began).turnEndsIn).toBeGreaterThan(TURN_DURATION - 1000);
  },
);

it('draws another map for each match, but none of a mission', async () => {
  const maps = app.get(MapService);
  const scenes = await Promise.all(
    Array.from({ length: 100 }, () => maps.getPlayable(RANDOM_MAP, 'item')),
  );
  const drawn = new Set(scenes.map(({ id }) => id));
  expect(drawn.size).toBeGreaterThan(5);
  expect(drawn).not.toContain('horrorbeach');
  await expect(maps.getPlayable(RANDOM_MAP, 'mission')).rejects.toThrow('Not for this mode');
});

it('asks who wants to be captain before a match with captains', async () => {
  vi.spyOn(globalThis, 'setTimeout');
  const [host, guest] = await Promise.all([connect('host'), connect('guest')]);
  const { id: roomId, hostId } = await sendOk<TRoom>(host, 'room:create', {
    name: 'Captains',
    mapId: 'jungle',
    mode: 'captain',
  });
  await sendOk(guest, 'room:join', { roomId });
  const volunteer = (isVolunteer: unknown) => send<TRoom>(host, 'room:update', { isVolunteer });
  // Found at once, as a message waits as long for its answer.
  const start = async (): Promise<() => void> => {
    await sendOk(host, 'room:start');
    return findLastTimer((ms) => ms === CAPTAIN_TIME);
  };
  expect(await volunteer(true)).toMatchObject({ ok: false });
  await sendOk(guest, 'room:update', { isReady: true });

  const asked = next(guest, 'room:changed');
  await sendOk(host, 'room:start');
  expect(await asked).toMatchObject({ isPlaying: false, volunteers: [] });
  expect(await send(host, 'room:start')).toMatchObject({ ok: false });
  expect(await volunteer('yes')).toMatchObject({ ok: false });
  expect(await volunteer(true)).toMatchObject({ data: { volunteers: [hostId] } });
  expect(await volunteer(false)).toMatchObject({ data: { volunteers: [] } });

  // The choice ends with the mode, or when someone is no longer ready.
  const changed = await sendOk<TRoom>(host, 'room:update', { mode: 'cap-notem' });
  expect(changed.volunteers).toBeUndefined();
  const launchTooEarly = await start();
  await sendOk(guest, 'room:update', { isReady: false });
  const ended = next(guest, 'room:changed');
  launchTooEarly();
  expect((await ended).volunteers).toBeUndefined();

  await sendOk(guest, 'room:update', { isReady: true });
  const launch = await start();
  const started = next(guest, 'match:started');
  launch();
  const { state } = await started;
  expect(state.mode).toBe('cap-notem');
  expect(state.characters.map(({ isCaptain }) => isCaptain)).toEqual([true, true]);
  const [listed] = await sendOk<TRoomSummary[]>(host, 'room:list');
  expect(listed).toMatchObject({ isPlaying: true });
  const info = await sendOk<TRoomInfo>(guest, 'room:info', { roomId: listed?.id });
  expect(info).toMatchObject({ mode: 'cap-notem', turnTime: TURN_DURATION, isPlaying: true });
  expect(info.players.map(({ name }) => name).sort()).toEqual(['guest', 'host']);
  // What someone wears is only for those in the room.
  expect(info.players[0]).not.toHaveProperty('outfit');
  expect(await send(guest, 'room:info', { roomId: 'none' })).toMatchObject({ ok: false });
  const { room } = await sendOk<{ room?: TRoom }>(host, 'session:resume');
  expect(room?.volunteers).toBeUndefined();
});

it('pays each player for one card after a match', async () => {
  vi.spyOn(globalThis, 'setTimeout');
  const { host, guest, state } = await startMatch();
  const ids = new Map(state.characters.map(({ name, id }) => [name, id]));
  const [hostId = '', guestId = ''] = [ids.get('host'), ids.get('guest')];
  const goldOf = async (id: string) => (await app.get(UserService).findById(id))?.gold ?? 0;
  const before = await Promise.all([goldOf(hostId), goldOf(guestId)]);
  const cards = app.get(ResultCardService);
  const roomId = (await sendOk<{ room: TRoom }>(host, 'session:resume')).room.id;
  // So that the cards are of gold.
  vi.spyOn(Math, 'random').mockReturnValue(0);
  const pay = { exp: 100, gold: 1000 };
  const open = () => {
    const pays = [hostId, guestId].map((id) => [id, pay] as const);
    cards.open(roomId, new Map(pays), state, 0);
  };

  expect(await send(host, 'match:card', 1)).toMatchObject({ ok: false });
  const shown = next(guest, 'match:cards');
  open();
  expect(await shown).toMatchObject({ cards: [] });
  for (const card of [-1, 8, 1.5, '1', null]) {
    expect(await send(host, 'match:card', card)).toMatchObject({ ok: false });
  }
  const turned = next(guest, 'match:cards');
  const replies = await Promise.all([1, 2, 1].map((card) => send(host, 'match:card', card)));
  expect(replies.filter(({ ok }) => ok)).toHaveLength(1);
  expect((await turned).cards).toEqual([
    { card: 1, playerId: hostId, name: 'host', exp: 0, gold: 10 },
  ]);
  expect(await goldOf(hostId)).toBe(before[0] + 10);
  expect(await send(guest, 'match:card', 1)).toMatchObject({ ok: false });

  const given = next(host, 'match:cards');
  const paid = next(guest, 'profile:changed');
  runTimer(CARD_TIME);
  expect((await given).cards.map(({ playerId }) => playerId)).toEqual([hostId, guestId]);
  expect((await paid).gold).toBe(before[1] + 10);
  expect(await send(guest, 'match:card', 3)).toMatchObject({ ok: false });

  // A payment that fails can be tried again, and who leaves without a card gets none.
  open();
  vi.spyOn(app.get(MatchRepository), 'pay').mockRejectedValueOnce(new Error('No database'));
  expect(await send(guest, 'match:card', 0)).toMatchObject({ ok: false });
  const left = next(guest, 'match:cards');
  await sendOk(host, 'room:leave');
  // Leaving ended the match, which has cards of its own for who stayed.
  expect((await left).cards).toEqual([]);
  await sendOk(guest, 'match:card', 0);
  cards.close(roomId);
  expect(await goldOf(hostId)).toBe(before[0] + 10);
});

it('lets one player practise against scarecrows', async () => {
  const [host, guest] = await Promise.all([connect('host'), connect('guest')]);
  const room = await sendOk<TRoom>(host, 'room:create', {
    name: 'Practice',
    mapId: 'scarecrow1',
    mode: 'mission',
  });
  expect(room.players).toMatchObject([{ team: 2 }]);
  expect(await send(host, 'room:update', { team: 1 })).toMatchObject({ ok: false });
  expect(await send(host, 'room:update', { mode: 'item' })).toMatchObject({ ok: false });
  expect(await send(host, 'room:update', { mapId: 'maple' })).toMatchObject({ ok: false });
  expect(await send(host, 'room:update', { weaponId: 'dragon' })).toMatchObject({ ok: false });
  await sendOk(host, 'room:update', {
    mapId: 'scarecrow2',
    difficulty: 'hard',
    weaponId: 'bee',
  });

  const started = next(host, 'match:started');
  await sendOk(host, 'room:start');
  const { state } = await started;
  expect(state).toMatchObject({
    mapId: 'horrorbeach',
    activeId: room.hostId,
    mission: { missionId: 'scarecrow2', difficulty: 'hard', level: 1, turnsLeft: 24 },
  });
  expect(state.characters).toHaveLength(21);
  expect(state.characters[0]).toMatchObject({ weaponId: 'bee' });
  expect(await send(guest, 'room:join', { roomId: room.id })).toMatchObject({ ok: false });

  await finishLoading(host);
  const ended = nextUpdate(host);
  await sendOk(host, 'match:action', { type: 'pass' });
  expect((await ended).state).toMatchObject({ activeId: room.hostId, turn: 2 });
});

it('plays for bots, and sends away whom the host does not want', async () => {
  vi.spyOn(globalThis, 'setTimeout');
  const [host, guest] = await Promise.all([connect('host'), connect('guest')]);
  const { id: roomId } = await sendOk<TRoom>(host, 'room:create', {
    name: 'Bots',
    mapId: 'jungle',
    mode: 'item',
  });
  const joined = await sendOk<TRoom>(guest, 'room:join', { roomId });
  expect(await send(guest, 'room:update', { addBot: 7 })).toMatchObject({ ok: false });
  const guestId = joined.players[1]?.id;
  const kicked = next(guest, 'room:kicked');
  const alone = await sendOk<TRoom>(host, 'room:update', { kick: guestId });
  await kicked;
  expect(alone.players).toHaveLength(1);
  expect(await send(guest, 'room:join', { roomId })).toMatchObject({ ok: true });
  await sendOk(guest, 'room:leave');

  // Three of the host's team, and all of the other.
  for (const toggleSlot of [1, 2, 3, 4, 5, 6, 7]) {
    await sendOk(host, 'room:update', { toggleSlot });
  }
  for (const toggleSlot of [0, 2.5, 8]) {
    expect(await send(host, 'room:update', { toggleSlot })).toMatchObject({ ok: false });
  }
  expect(await send(guest, 'room:join', { roomId })).toMatchObject({ ok: false });
  for (const toggleSlot of [4, 5, 6, 7]) await sendOk(host, 'room:update', { toggleSlot });

  for (const addBot of [7, 5, 4, 6]) await sendOk(host, 'room:update', { addBot });
  expect(await send(host, 'room:update', { addBot: 7 })).toMatchObject({ ok: false });
  const { players } = (await sendOk<{ room: TRoom }>(host, 'session:resume')).room;
  const setBot = { id: players[1]?.id, level: 'hard' };
  const changed = await sendOk<TRoom>(host, 'room:update', { setBot });
  expect(changed.players[1]).toMatchObject({ botLevel: 'hard', team: 2, slot: 7 });
  expect(getUpgrade(changed.players[1]?.abilities ?? [], 'cannon')).toBe(8);
  const bare = await sendOk<TRoom>(host, 'room:update', {
    setBot: { id: players[1]?.id, hasSet: false, hasRing: false },
  });
  expect(bare.players[1]).toMatchObject({ botLevel: 'hard', abilities: [] });
  const wrong = { id: players[1]?.id, hasRing: 'yes' };
  expect(await send(host, 'room:update', { setBot: wrong })).toMatchObject({ ok: false });
  const shape = (index: number, trait: string) =>
    send<TRoom>(host, 'room:update', { setBot: { id: players[index]?.id, trait } });
  await shape(1, 'pissed');
  const shaped = await shape(2, 'pissed');
  if (!shaped.ok) throw new Error(shaped.reason);
  expect(shaped.data.players[1]).toMatchObject({ botTrait: 'pissed', botLevel: 'hard' });
  // Each has a name of its own.
  expect(new Set(shaped.data.players.map(({ name }) => name)).size).toBe(5);
  expect(await shape(1, 'spoon')).toMatchObject({ ok: false });
  const arm = (id: unknown, weaponId: string) =>
    send<TRoom>(host, 'room:update', { setBot: { id, weaponId } });
  const armed = await arm(players[1]?.id, 'boomerang');
  expect(armed.ok && armed.data.players[1]).toMatchObject({
    botLevel: 'hard',
    weaponId: 'boomerang',
  });
  expect(await arm(players[1]?.id, 'spoon')).toMatchObject({ ok: false });
  // People choose their own.
  const kept = await arm(players[0]?.id, 'boomerang');
  expect(kept.ok && kept.data.players[0]?.weaponId).toBe(players[0]?.weaponId);
  const started = next(host, 'match:started');
  await sendOk(host, 'room:start');
  const { state } = await started;
  expect(state.characters.find(({ id }) => id === players[1]?.id)?.weaponId).toBe('boomerang');
  await finishLoading(host);
  const isHostsTurn = state.characters.find(({ id }) => id === state.activeId)?.name === 'host';
  if (isHostsTurn) {
    const passed = nextUpdate(host);
    await sendOk(host, 'match:action', { type: 'pass' });
    await passed;
  }
  const played = nextUpdate(host);
  runLastTimer((wait) => wait >= BOT_DELAY.turn && wait < TURN_DURATION);
  expect((await played).events.length).toBeGreaterThan(0);

  // Nobody is left to watch: the room and its match are gone.
  await sendOk(host, 'room:leave');
  expect(await sendOk<TRoom[]>(host, 'room:list')).toEqual([]);
});

it('shows a walk to those who watch in fewer messages, with the same end', async () => {
  const { host, guest, state } = await startMatch();
  const isHost = state.characters.find(({ id }) => id === state.activeId)?.name === 'host';
  const [active, other] = isHost ? [host, guest] : [guest, host];
  const counts = new Map([active, other].map((client) => [client, 0]));
  let watched = 0;
  for (const client of counts.keys()) {
    client.on('match:events', ({ events }) => {
      counts.set(client, (counts.get(client) ?? 0) + 1);
      if (client === other) watched += events.filter(({ type }) => type === 'walk').length;
    });
  }
  // One of the two ways is free for more than a step.
  for (const direction of [1, 1, 1, -1, -1, -1]) {
    await sendOk(active, 'match:action', { type: 'move', direction, distance: 3 });
  }
  await sendOk(active, 'match:action', { type: 'pass' });
  await vi.waitFor(() => {
    expect(matches.get(other)?.version).toBe(matches.get(active)?.version);
  });
  expect(matches.get(other)?.state).toEqual(matches.get(active)?.state);
  expect(counts.get(active)).toBe(7);
  expect(counts.get(other)).toBeLessThan(7);
  expect(watched).toBeGreaterThan(0);
});

it('passes for a player who takes too long', async () => {
  vi.spyOn(globalThis, 'setTimeout');
  const { host, state } = await startMatch();

  const passed = nextUpdate(host);
  runTimer(TURN_DURATION + INTRO_TIME);
  expect((await passed).state).toMatchObject({ turn: state.turn + 1 });
});

it('stops the clock while a shot is charged, but not for ever', async () => {
  vi.spyOn(globalThis, 'setTimeout');
  const { host, guest, state } = await startMatch();
  const isHost = state.characters.find(({ id }) => id === state.activeId)?.name === 'host';
  const [active, other] = isHost ? [host, guest] : [guest, host];
  expect(await send(other, 'match:charge', true)).toMatchObject({ ok: false });

  const stopped = next(other, 'match:clock');
  await sendOk(active, 'match:charge', true);
  expect(await stopped).toMatchObject({ turn: state.turn, isStopped: true });
  const goesOn = next(other, 'match:clock');
  await sendOk(active, 'match:charge', false);
  const { turnEndsIn, isStopped } = await goesOn;
  expect(isStopped).toBe(false);
  expect(turnEndsIn).toBeLessThanOrEqual(TURN_DURATION + INTRO_TIME);

  await sendOk(active, 'match:charge', true);
  const passed = nextUpdate(other);
  runLastTimer(
    (wait) =>
      wait > TURN_DURATION + INTRO_TIME && wait <= TURN_DURATION + INTRO_TIME + CHARGE_PAUSE,
  );
  expect((await passed).state).toMatchObject({ turn: state.turn + 1 });
});

it('keeps the place of a player who comes back, and removes one who does not', async () => {
  vi.spyOn(globalThis, 'setTimeout');
  const { host, guest, state } = await startMatch();

  guest.disconnect();
  const returned = await connect('guest');
  const resumed = await sendOk<{ match: TLiveMatch }>(returned, 'session:resume');
  expect(resumed.match.state.characters).toEqual(state.characters);
  expect(resumed.match.turnEndsIn).toBeGreaterThan(0);

  const waits = () => vi.mocked(setTimeout).mock.calls.filter(([, ms]) => ms === ABSENCE_LIMIT);
  const before = waits().length;
  const ended = nextUpdate(host);
  returned.disconnect();
  await vi.waitFor(() => {
    expect(waits().length).toBeGreaterThan(before);
  });
  runTimer(ABSENCE_LIMIT);
  expect((await ended).state.winner).toBe(1);
});

it('gives the room of a host who is away to the next player, and starts nothing without them', async () => {
  vi.spyOn(globalThis, 'setTimeout');
  const [host, guest] = await Promise.all([connect('host'), connect('guest')]);
  const { id: roomId, hostId } = await sendOk<TRoom>(host, 'room:create', {
    name: 'Away',
    mapId: 'jungle',
    mode: 'captain',
  });
  await sendOk(guest, 'room:join', { roomId });
  await sendOk(guest, 'room:update', { isReady: true });
  const asked = next(guest, 'room:changed');
  await sendOk(host, 'room:start');
  // Found at once, as a message waits as long for its answer.
  const launch = findLastTimer((ms) => ms === CAPTAIN_TIME);
  await asked;

  const left = next(guest, 'room:changed');
  host.disconnect();
  expect((await left).hostId).toBe(hostId);
  // Found before the launch, as the database's idle connections wait as long.
  const remove = findLastTimer((ms) => ms === ROOM_ABSENCE_LIMIT);
  const refused = next(guest, 'room:changed');
  launch();
  const room = await refused;
  expect(room.isPlaying).toBe(false);
  expect(room.volunteers).toBeUndefined();

  const passedOn = next(guest, 'room:changed');
  remove();
  const { hostId: nextHost, players } = await passedOn;
  expect(players.map(({ name }) => name)).toEqual(['guest']);
  expect(nextHost).toBe(players[0]?.id);
});

it('replaces the older socket of an account', async () => {
  const older = await connect('host');
  const disconnected = new Promise((resolve) => older.on('disconnect', resolve));
  const newer = await connect('host');
  expect(await disconnected).toBe('io server disconnect');
  await sendOk(newer, 'room:list');
});

it('refuses a socket without a session or from another site', async () => {
  const refusal = (client: TClient) =>
    new Promise((resolve) =>
      client.on('connect_error', ({ message }) => {
        resolve(message);
      }),
    );
  expect(await refusal(open(''))).toBe('Unauthorized');
  expect(await refusal(open(cookies.host ?? '', 'https://evil.example'))).toBe('Unauthorized');
});

it('tells the lobby who is in it', async () => {
  const host = open(cookies.host ?? '');
  let names = new Map<string, string>();
  host.on('lobby:players', (players) => {
    names = new Map(players.map(({ id, name }) => [id, name]));
  });
  host.on('lobby:joined', ({ id, name }) => names.set(id, name));
  host.on('lobby:left', (id) => names.delete(id));
  const see = (expected: string[]) =>
    vi.waitFor(() => {
      expect([...names.values()]).toEqual(expected);
    });
  await see(['host']);
  const guest = open(cookies.guest ?? '');
  const listed: TLobbyPlayer[] = await next(guest, 'lobby:players');
  expect(listed.map(({ name }) => name)).toEqual(['host', 'guest']);
  await see(['host', 'guest']);
  await sendOk(guest, 'room:create', { name: 'Away', mapId: 'jungle', mode: 'item' });
  await see(['host']);
  // Whoever comes back heard nothing of the rooms meanwhile.
  const rooms = next(guest, 'room:list');
  await sendOk(guest, 'room:leave');
  expect(await rooms).toMatchObject([{ name: 'Away' }]);
  await see(['host', 'guest']);
  guest.disconnect();
  await see(['host']);
});

it('brings a message to the room or the lobby of its sender only', async () => {
  const [host, guest] = await Promise.all([connect('host'), connect('guest')]);
  const inLobby = [next(host, 'chat:message'), next(guest, 'chat:message')] as const;
  await sendOk(host, 'chat:send', '  <b>hi</b>\n\u202Eall ');
  const message = { roomId: null, name: 'host', text: '<b>hi</b> all' };
  expect(await Promise.all(inLobby)).toEqual([message, message]);

  const { id: roomId } = await sendOk<TRoom>(host, 'room:create', {
    name: 'Talk',
    mapId: 'jungle',
    mode: 'item',
  });
  const heard: unknown[] = [];
  guest.on('chat:message', (body) => heard.push(body));
  const inRoom = next(host, 'chat:message');
  await sendOk(host, 'chat:send', 'secret');
  expect(await inRoom).toEqual({ roomId, name: 'host', text: 'secret' });
  const unheard = next(host, 'chat:message').then(() => 'heard');
  await sendOk(guest, 'chat:send', 'anyone?');
  await sendOk(host, 'room:list');
  expect(heard).toEqual([{ roomId: null, name: 'guest', text: 'anyone?' }]);
  expect(await Promise.race([unheard, Promise.resolve('nothing')])).toBe('nothing');

  for (const body of [undefined, null, 5, {}, ['x'], ' \n ', 'x'.repeat(257)]) {
    expect(await send(host, 'chat:send', body)).toEqual({ ok: false, reason: 'Invalid message' });
  }
  for (let sent = 2; sent < CHAT_LIMIT.count; sent++) await sendOk(host, 'chat:send', 'again');
  expect(await send(host, 'chat:send', 'again')).toEqual({ ok: false, reason: 'Not so fast' });
});

it('makes friends, who whisper and invite each other', async () => {
  const [host, guest] = await Promise.all([connect('host'), connect('guest')]);
  const friendsOf = (client: TClient) => sendOk<TFriends>(client, 'friend:list');
  const idOf = async (name: string) =>
    (await app.get(UserService).findPlayerByName(name))?.id ?? '';
  const [hostId, guestId] = await Promise.all([idOf('host'), idOf('guest')]);
  // Far enough apart for all of these to be allowed.
  const { now } = Date;
  let waited = 0;
  vi.spyOn(Date, 'now').mockImplementation(() => now() + waited);
  const wait = () => (waited += CHAT_LIMIT.period);
  wait();

  expect(await send(host, 'friend:add', 'nobody')).toMatchObject({ ok: false });
  expect(await send(host, 'friend:add', 'HOST')).toEqual({ ok: false, reason: 'This is you' });
  const told = next(guest, 'friend:changed');
  expect(await sendOk(host, 'friend:add', 'guest')).toBe('asked');
  await told;
  expect(await send(host, 'friend:add', 'guest')).toMatchObject({ ok: false });
  expect(await friendsOf(host)).toEqual({ friends: [], requests: [] });
  expect(await friendsOf(guest)).toMatchObject({ friends: [], requests: [{ id: hostId }] });
  expect(await sendOk(guest, 'friend:add', 'host')).toBe('accepted');
  expect(await friendsOf(host)).toMatchObject({
    friends: [{ id: guestId, name: 'guest', place: 'lobby' }],
    requests: [],
  });
  expect(await send(guest, 'friend:add', 'host')).toMatchObject({ ok: false });

  wait();
  const invited = next(guest, 'room:invited');
  expect(await send(host, 'room:invite', guestId)).toMatchObject({ ok: false });
  const { id: roomId } = await sendOk<TRoom>(host, 'room:create', {
    name: 'Friends',
    mapId: 'jungle',
    mode: 'item',
  });
  await sendOk(host, 'room:invite', guestId);
  expect(await invited).toEqual({ roomId, roomName: 'Friends', from: 'host' });

  // It passes from a room to the lobby.
  const heard = [next(host, 'chat:message'), next(guest, 'chat:message')] as const;
  await sendOk(host, 'chat:whisper', { to: 'guest', text: 'psst' });
  const whisper = { roomId: null, name: 'host', to: 'guest', text: 'psst' };
  expect(await Promise.all(heard)).toEqual([whisper, whisper]);
  for (const to of ['nobody', 'host', '', null]) {
    expect(await send(host, 'chat:whisper', { to, text: 'x' })).toMatchObject({ ok: false });
  }

  await sendOk(guest, 'room:join', { roomId });
  expect(await send(host, 'room:invite', guestId)).toMatchObject({ ok: false });
  expect(await friendsOf(host)).toMatchObject({ friends: [{ place: 'room' }] });

  expect(await sendOk(host, 'player:info', guestId)).toMatchObject({ name: 'guest', outfit: [] });
  expect(await sendOk(host, 'player:info', guestId)).not.toHaveProperty('gold');
  for (const event of ['player:info', 'room:invite', 'friend:remove']) {
    expect(await send(host, event, 'x')).toEqual({ ok: false, reason: 'Invalid id' });
  }

  // A match knows who are friends, for what it pays them.
  await sendOk(guest, 'room:update', { isReady: true });
  const started = next(guest, 'match:started');
  await sendOk(host, 'room:start');
  expect((await started).state.friendships).toEqual([[hostId, guestId]]);

  await sendOk(guest, 'friend:remove', hostId);
  expect(await friendsOf(host)).toEqual({ friends: [], requests: [] });
});

it('survives hostile messages', async () => {
  const { host, state } = await startMatch();
  const guestId = state.characters.find(({ name }) => name === 'guest')?.id;
  const bodies = [
    undefined,
    null,
    0,
    'text',
    [],
    {},
    { name: 'x', mapId: 'jungle' },
    { name: 'x', mapId: 'jungle', mode: 'mission' },
    { name: 'x', mapId: 'scarecrow1', mode: 'item' },
    { name: 'x', mapId: '../maps', mode: 'item' },
    { name: 'x', mapId: '__proto__', mode: 'item' },
    { name: 'x', mapId: '__proto__', mode: 'mission' },
    { name: {}, mapId: [] },
    { name: 'x'.repeat(31), mapId: 'jungle', mode: 'item' },
    { roomId: { toString: 'x' } },
    { type: 'move', direction: 2, distance: 5 },
    { type: 'move', direction: 1, distance: '5' },
    { type: 'special' },
    { type: 'shoot', facing: 1, angle: null, power: 1 },
    { type: 'shoot', facing: 1, angle: 40, power: 99 },
    { type: 'shoot', facing: 1, angle: 170, power: 1 },
    { type: 'shoot', facing: 0, angle: 40, power: 1 },
    { type: 'use', slot: 'all' },
    { type: 'use', slot: 0 },
    { type: 'use', slot: '__proto__' },
    { type: 'drop', slot: 3 },
    { type: 'drop', slot: 0 },
    { type: 'constructor' },
    Buffer.from('binary'),
  ];

  for (const event of ['room:create', 'room:join', 'match:action']) {
    for (const body of bodies) {
      expect(await send(host, event, body)).toMatchObject({ ok: false });
      (host as unknown as Socket).emit(event, body);
    }
    expect(await send(host, event)).toMatchObject({ ok: false });
    expect(await send(host, event, {}, {}, {})).toMatchObject({ ok: false });
    (host as unknown as Socket).emit(event);
  }
  // Written past the client's own encoder, which such a depth overflows.
  host.io.engine.write(`2["match:action",${'['.repeat(4900)}${']'.repeat(4900)}]`);
  host.io.engine.write('2["room:join",{"__proto__":{"roomId":"x"}}]');
  expect(await send(host, 'room:update', { team: 3 })).toMatchObject({ ok: false });

  const { match } = await sendOk<{ match: TLiveMatch }>(host, 'session:resume');
  expect(match.state.characters.some(({ id }) => id === guestId)).toBe(true);
});
