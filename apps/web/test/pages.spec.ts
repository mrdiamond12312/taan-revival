import { PART, pickOutfit, type TMatchState, type TOutfit, type TRoom } from '@taan/game';
import { describe, expect, it } from 'vitest';

import { describeDays, describeTimeLeft } from '@/helpers/describe-days';
import { getSessionPath } from '@/layouts/Game/components/Connection/helpers/get-session-path';
import { getReturnPath } from '@/pages/auth/helpers/get-return-path';
import { getStartProblem } from '@/pages/room/helpers/get-start-problem';
import { getBuyProblem, getGiftProblem } from '@/pages/shop/helpers/get-buy-problem';
import type { TOffer } from '@/pages/shop/helpers/get-offers';

const host = { id: '1', name: 'a', team: 1, slot: 0, isReady: false, weaponId: 'bee' } as const;
const guest = { id: '2', name: 'b', team: 2, slot: 4, isReady: true, weaponId: 'bee' } as const;
const room: TRoom = {
  id: 'r',
  name: 'Room',
  mode: 'item',
  difficulty: 'easy',
  turnTime: 30_000,
  mapId: 'one',
  hostId: '1',
  isPlaying: false,
  players: [host, guest],
  closedSlots: [],
};

it('keeps the player on the page of the room or match', () => {
  const state: TMatchState = {
    mode: 'item',
    mapId: 'one',
    seed: 1,
    turn: 1,
    wind: 0,
    activeId: '1',
    characters: [],
    craters: [],
    boxes: [],
    gauges: { 1: 0, 2: 0 },
  };
  expect(getSessionPath({ room: null, match: null })).toBe('/lobby');
  expect(getSessionPath({ room, match: null })).toBe('/room');
  expect(getSessionPath({ room, match: { state, events: [], turnEndsAt: 0 } })).toBe('/match');
});

it('returns to the page that asked for the login', () => {
  expect(getReturnPath({ from: '/room' })).toBe('/room');
  expect(getReturnPath(null)).toBe('/lobby');
});

it('dresses a player the same every time, with clothes for its sex', () => {
  const make = (id: number, type: number, sex: 0 | 1 | 2): TOutfit => ({
    id,
    name: '',
    type,
    sex,
    types: [type],
    level: 1,
    price: 100,
  });
  const outfits = [make(1, PART.clothes, 1), make(2, PART.clothes, 2), make(3, PART.hair, 0)];
  const looks = Array.from({ length: 20 }, (_, id) => pickOutfit(String(id), outfits));
  expect(pickOutfit('0', outfits)).toEqual(looks[0]);
  expect(new Set(looks.map((look) => look.join()))).toEqual(new Set(['male,1,3', 'female,2,3']));
  expect(pickOutfit('0', [])).toHaveLength(1);
});

it('says why something cannot be bought', () => {
  const hat: TOffer = {
    key: 'outfit-7',
    kind: 'outfit',
    id: 7,
    name: '',
    type: PART.hat,
    sex: 0,
    level: 1,
    price: 100,
    picture: '',
    details: [],
  };
  const buyer = {
    exp: 0,
    gold: 100,
    silver: 0,
    sex: 1,
    owned: [],
    isRecolored: false,
    cardCount: 10,
  } as const;
  expect(getBuyProblem(hat, buyer)).toBeUndefined();
  expect(getBuyProblem(hat, { ...buyer, gold: 99 })).toBe('Không đủ vàng');
  expect(getBuyProblem(hat, { ...buyer, owned: [7] })).toMatch(/đã có/);
  expect(getBuyProblem(hat, { ...buyer, owned: [7], isRecolored: true })).toBeUndefined();
  expect(getBuyProblem({ ...hat, isSilver: true }, buyer)).toBe('Không đủ BẠC');
  expect(getBuyProblem({ ...hat, isSilver: true }, { ...buyer, silver: 100 })).toBeUndefined();
  expect(getGiftProblem(hat, 0)).toBeUndefined();
  expect(getGiftProblem({ ...hat, kind: 'gem' }, 0)).toMatch(/Bingo/);
  expect(getBuyProblem({ ...hat, level: 2 }, buyer)).toMatch(/Cấp/);
  expect(getBuyProblem({ ...hat, sex: 2 }, buyer)).toMatch(/không hợp/);
  expect(getBuyProblem({ ...hat, kind: 'jewelry' }, { ...buyer, owned: [7] })).toBeUndefined();
  expect(getBuyProblem({ ...hat, kind: 'card' }, buyer)).toMatch(/tối đa/);
});

it('tells how long something lasts, and how much of it is left', () => {
  const now = Date.parse('2026-01-01T00:00:00Z');
  const tell = (hours: number) =>
    describeTimeLeft(new Date(now + hours * 3_600_000).toISOString(), now);
  expect([describeDays(7), describeDays()]).toEqual(['7 ngày', 'Vĩnh viễn']);
  expect([tell(7 * 24), tell(25), tell(24), tell(0.1), tell(-5)]).toEqual([
    'Còn 7 ngày',
    'Còn 2 ngày',
    'Còn 24 giờ',
    'Còn 1 giờ',
    'Còn 1 giờ',
  ]);
  expect(describeTimeLeft(null)).toBeUndefined();
});

describe('getStartProblem', () => {
  it('does not ask the host to be ready', () => {
    expect(getStartProblem(room)).toBeUndefined();
  });

  it('needs both teams and everyone ready', () => {
    expect(getStartProblem({ ...room, players: [host] })).toMatch(/both teams/i);
    expect(getStartProblem({ ...room, mode: 'mission', players: [host] })).toBeUndefined();
    const waiting = { ...room, players: [host, { ...guest, isReady: false }] };
    expect(getStartProblem(waiting)).toMatch(/ready/);
  });
});
