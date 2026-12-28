import { describe, expect, it } from 'vitest';

import {
  ABILITY,
  applyAction,
  createMatch,
  createMasterRing,
  drawAbilities,
  getBotAbilities,
  getForm,
  getItemSlots,
  getJewelryPay,
  getRating,
  getReward,
  getSetAbilities,
  getUpgrade,
  PART,
  sumAbility,
  type TAbility,
} from '../src';

import { createPlayers, createTerrain, expectOk, startMatch } from './helpers';

describe('getSetAbilities', () => {
  const { friendlyFire, walkTime, ghostMove, charge, health, attack } = ABILITY;
  const TYPES = [friendlyFire, walkTime, ghostMove, charge, health, attack];

  // The premium ones are on the original's card of an item.
  it.each([
    [[], [0, 0, 0, 0, 0, 0]],
    [[2], [-40, 0, 0, 0, 0, 0]],
    [
      [2, 2],
      [-40, 500, 100, 0, 0, 0],
    ],
    [
      [2, 2, 2],
      [-40, 500, 100, 20, 0, 0],
    ],
    [
      [2, 2, 2, 2],
      [-40, 500, 100, 20, 50, 10],
    ],
    [
      [2, 2, 2, 2, 2],
      [-40, 500, 100, 20, 50, 10],
    ],
    [
      [1, 1, 1, 1],
      [-20, 200, 50, 10, 20, 5],
    ],
    [
      [2, 2, 1, 1],
      [-40, 500, 100, 10, 20, 5],
    ],
    [
      [4, 0, 2],
      [-40, 0, 0, 0, 0, 0],
    ],
  ])('gives for the grades %j: %j', (grades, values) => {
    const abilities = getSetAbilities(grades);
    expect(TYPES.map((type) => sumAbility(abilities, type))).toEqual(values);
  });
});

describe('drawAbilities', () => {
  const groups = [
    [
      { type: 7, from: 5, to: 10 },
      { type: 13, from: 0.01, to: 0.03 },
    ],
    [],
  ];

  it('takes one of each group, and another one for an empty group', () => {
    for (const number of [0, 0.3, 0.6, 0.999]) {
      const types = drawAbilities(groups, () => number).map(({ type }) => type);
      expect([...types].sort((a, b) => a - b)).toEqual([7, 13]);
    }
  });

  it('keeps to the range, also below zero', () => {
    const [ability] = drawAbilities([[{ type: 26, from: -5, to: -25 }]], () => 0.5);
    expect(ability).toEqual({ type: 26, value: -15 });
  });

  it('does not round a fixed value', () => {
    const [ability] = drawAbilities([[{ type: 112, from: 14.4, to: 14.4 }]], () => 0.7);
    expect(ability).toEqual({ type: 112, value: 14.4 });
  });
});

it.each([
  // On the original's card of a ring, which shows them rounded: -5, 17, 0.13 and 11.
  [9, -5, -5, -25, 'C-'],
  [15, 17.4, 10, 35, 'C+'],
  [31, 0.134, 0.06, 0.18, 'A-'],
  [40, 11.2, 3, 12, 'S'],
  // The ends, and one that comes out a hair too low.
  [40, 12, 3, 12, 'S'],
  [7, 0.3, 0, 1, 'B-'],
  [112, 14.4, 14.4, 14.4, undefined],
])('rates ability %i of %f from %f to %f as %s', (type, value, from, to, rating) => {
  expect(getRating({ type, value }, [[], [{ type, from, to }]])).toBe(rating);
});

it('upgrades only the weapon of the ring', () => {
  const ring = [{ type: 33, value: 8 }];
  expect(getUpgrade(ring, 'dynamite')).toBe(8);
  expect(getUpgrade(ring, 'cannon')).toBeUndefined();
  expect(getUpgrade(ring, 'dragon')).toBeUndefined();
});

it('shows the better form only with a ring for it', () => {
  expect(getForm([{ type: 33, value: 8 }], 'dynamite')).toBe('dynamite2');
  expect(getForm([{ type: 33, value: 8 }], 'cannon')).toBe('cannon');
  expect(getForm(undefined, 'cannon')).toBe('cannon');
  for (const id of ['boomerang', 'marbles', 'gravitydagger']) {
    expect(getForm(createMasterRing(5), id)).toBe(`${id}2`);
  }
  expect(getForm(createMasterRing(5), 'dragon')).toBe('dragon');
  // Rings that players already have keep their weapon.
  expect(getForm([{ type: 43, value: 8 }], 'budu')).toBe('budu2');
});

it('gives bots what their clothes give, and a ring, each only when it is on', () => {
  const clothes = [PART.clothes, PART.hair, PART.eye, PART.mouth].map((type, id) => ({
    id,
    name: '',
    type,
    sex: 0 as const,
    types: [type],
    level: 1,
    price: 1,
  }));
  const grades = { 0: 2, 1: 2, 2: 2, 3: 2 };
  const bot = { id: 'bot', level: 'nightmare', hasSet: true, hasRing: true } as const;
  const setOnly = getBotAbilities({ ...bot, hasRing: false }, clothes, grades);
  expect(setOnly).toEqual(getSetAbilities([2, 2, 2, 2]));
  expect(getUpgrade(setOnly, 'cannon')).toBeUndefined();
  const best = getBotAbilities(bot, clothes, grades);
  expect(sumAbility(best, ABILITY.health)).toBe(50);
  expect(getUpgrade(best, 'budu')).toBe(12);
  const ringOnly = getBotAbilities({ ...bot, hasSet: false }, clothes, grades);
  expect(ringOnly).toEqual(createMasterRing(12));
  expect(getBotAbilities({ ...bot, hasSet: false, hasRing: false }, clothes, grades)).toEqual([]);
});

it('adds up what bracelets pay before it drops a fraction', () => {
  const abilities = [
    { type: 100, value: 3.6 },
    { type: 110, value: 6.4 },
    { type: 111, value: 5 },
    { type: 104, value: 20 },
  ];
  const deeds = { isWon: true, isAlive: true, isWonAsCaptain: false, medals: 0, kills: 2 };
  expect(getJewelryPay(abilities, { exp: 100, gold: 205 }, deeds)).toEqual({ exp: 16, gold: 20 });
});

describe('abilities in a match', () => {
  const terrain = createTerrain();
  /** What a shot of p0 at p1, 400 pixels away, does with these on one of them. */
  const hit = (abilities: TAbility[], wearer: 'p0' | 'p1' = 'p0', team: 1 | 2 = 2): number => {
    const state = startMatch(terrain, 1, team, 2);
    state.wind = 0;
    state.boxes = [];
    state.characters = state.characters.map((c) => ({
      ...c,
      ...(c.id === 'p1' && { x: 800 }),
      ...(c.id === 'p2' && { x: 1500 }),
      ...(c.id === wearer && { abilities }),
    }));
    const copy = { ...terrain, cells: terrain.cells.slice() };
    const damages = [0.27, 0.28, 0.29, 0.3].map((power) => {
      const shot = { type: 'shoot', facing: 1, angle: 45, power } as const;
      const after = expectOk(applyAction(state, { ...copy, cells: copy.cells.slice() }, shot));
      return 1000 - (after.state.characters.find(({ id }) => id === 'p1')?.health ?? 0);
    });
    return Math.max(...damages);
  };
  const plain = hit([]);

  it('hits harder, softens hits, and spares teammates', () => {
    expect(plain).toBeGreaterThan(100);
    expect(hit([{ type: ABILITY.attack, value: 20 }])).toBeGreaterThan(plain + 10);
    expect(hit([{ type: 32, value: 20 }])).toBeGreaterThan(plain + 10);
    // The better form of another weapon.
    expect(hit([{ type: 33, value: 20 }])).toBe(plain);
    expect(hit([{ type: ABILITY.defense, value: 0.5 }], 'p1')).toBeCloseTo(plain / 2, -1);
    const mate = hit([], 'p0', 1);
    expect(hit([{ type: ABILITY.friendlyFire, value: -40 }], 'p0', 1)).toBeCloseTo(mate * 0.6, -1);
  });

  it('starts with more health and room for a fourth item, and pays more', () => {
    const abilities = [
      { type: ABILITY.health, value: 50 },
      { type: ABILITY.necklace, value: 1 },
      { type: 100, value: 10 },
    ];
    const players = createPlayers(1, 2).map((player, index) =>
      index === 0 ? { ...player, abilities } : player,
    );
    const spawns = [300, 900].map((x) => ({ x, y: 100, team: 0 }));
    const state = createMatch({ mode: 'item', mapId: 'test', seed: 1, terrain, spawns, players });
    const [mine, other] = ['p0', 'p1'].map((id) => state.characters.find((c) => c.id === id));
    if (!mine || !other) throw new Error('Someone is missing');
    expect([mine.health, mine.maxHealth, other.health]).toEqual([1050, 1050, 1000]);
    expect([getItemSlots(mine), getItemSlots(other)]).toEqual([4, 3]);

    mine.score.damage = other.score.damage = 5;
    const over = { ...state, winner: 'draw' as const };
    expect(getReward(over, 'p0')).toEqual({ exp: 78, gold: 200 });
    expect(getReward({ ...over, isSuper: true }, 'p1')).toEqual({ exp: 78, gold: 220 });
  });
});
