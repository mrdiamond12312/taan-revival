import { AFTERMATH, TMatchEvent, TRoom } from '@taan/game';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { MatchService } from '@/modules/match/services/match.service';

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

const [width, height] = [2000, 1000];
const cells = new Uint8Array(width * height).fill(1, width * 600);

const createRoom = (): TRoom => ({
  id: 'room',
  name: 'room',
  mode: 'item',
  mapId: 'flat',
  difficulty: 'easy',
  turnTime: 30_000,
  hostId: 'friend',
  isPlaying: true,
  closedSlots: [],
  players: (['friend', 'enemy', 'dead'] as const).map((id, slot) => ({
    id,
    name: id,
    team: id === 'enemy' ? 2 : 1,
    slot,
    isReady: true,
    weaponId: 'cannon',
    ...(id === 'dead' && { botLevel: 'easy' as const }),
  })),
});

it('lets a dead bot help its teammate only once the last shot has been seen', () => {
  const service = new MatchService({} as never, { close: vi.fn() } as never, {} as never);
  const spawns = [300, 900, 1500].map((x) => ({ x, y: 600 }));
  const scene = { id: 'flat', width, height, layers: [], spawns };
  const { state } = service.start(createRoom(), scene as never, { width, height, cells });
  for (const id of ['friend', 'enemy']) service.finishLoading('room', id);
  const dead = state.characters.find(({ id }) => id === 'dead');
  if (!dead) throw new Error('No bot');
  Object.assign(dead, { health: 0, ghost: { x: 0, y: 0, energy: 0 }, items: ['damage50'] });

  const updates: { at: number; events: TMatchEvent[] }[] = [];
  service.updates.subscribe(({ events }) => updates.push({ at: Date.now(), events }));
  // Until it is the friend's turn after a shot.
  for (let shots = 0; shots < 2; shots++) {
    const activeId = service.find('room')?.state.activeId ?? '';
    service.act('room', activeId, { type: 'shoot', facing: 1, angle: 45, power: 0.2 });
    if (activeId === 'enemy') break;
  }

  const shot = updates.at(-1);
  expect(shot?.events.some(({ type }) => type === 'explode')).toBe(true);
  expect(shot?.events.some(({ type }) => type === 'use')).toBe(false);
  const landed = Math.max(...(shot?.events ?? []).map(({ at }) => at));
  vi.advanceTimersByTime(landed + AFTERMATH - 1);
  expect(updates.at(-1)).toBe(shot);
  vi.advanceTimersByTime(3000);
  expect(updates.at(-1)?.events).toMatchObject([{ type: 'use', id: 'friend', itemId: 'damage50' }]);
  service.onModuleDestroy();
});
