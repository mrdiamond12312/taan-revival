import { describe, expect, it } from 'vitest';

import {
  applyAction,
  applyCrater,
  createMatch,
  getElevations,
  INTRO,
  introduce,
  MAX_HEALTH,
  removePlayer,
  TERRAIN,
  WEAPONS,
  type TMatchAction,
  type TMatchState,
  type TTerrain,
} from '../src';
import { findSlope } from '../src/movement';
import { drawRandom } from '../src/random';
import { distanceToBody } from '../src/shot';
import { isGround } from '../src/terrain';

import {
  createPlayers,
  createTerrain,
  expectOk,
  GROUND,
  hasSameCells,
  leanFor,
  startMatch,
} from './helpers';

const PASS: TMatchAction = { type: 'pass' };
const shootAt = (angle: number, power: number): TMatchAction => ({
  type: 'shoot',
  facing: 1,
  angle,
  power,
});

/** The same match with everyone on another weapon. */
const arm = (state: TMatchState, weaponId: string): TMatchState => ({
  ...state,
  characters: state.characters.map((character) => ({ ...character, weaponId })),
});

const play = (state: TMatchState, terrain: TTerrain, action: TMatchAction) =>
  expectOk(
    applyAction(action.type === 'shoot' ? leanFor(state, action.angle) : state, terrain, action),
  );

const findCharacter = (state: TMatchState, id: string) => {
  const character = state.characters.find((c) => c.id === id);
  if (!character) throw new Error(`No ${id}`);
  return character;
};

describe('createMatch', () => {
  it('prefers spawns of the own team, then of any team, then what is left', () => {
    const { characters } = createMatch({
      mode: 'notem',
      mapId: 'test',
      seed: 5,
      terrain: createTerrain(),
      spawns: [
        { x: 100, y: 50, team: 2 },
        { x: 200, y: 50, team: 0 },
        { x: 300, y: 50, team: 1 },
        { x: 400, y: 50, team: 2 },
      ],
      players: createPlayers(1, 1, 1),
    });
    expect(characters.map(({ x }) => x)).toEqual([300, 200, 100]);
    expect(characters.every(({ y, health }) => y === GROUND && health === MAX_HEALTH)).toBe(true);
  });

  it('starts players at different places from match to match, but never close together', () => {
    const starts = Array.from({ length: 30 }, (_, seed) =>
      createMatch({
        mode: 'notem',
        mapId: 'test',
        seed,
        terrain: createTerrain(),
        spawns: [100, 190, 280, 900, 990].map((x) => ({ x, y: 50, team: 0 })),
        players: createPlayers(1, 2),
      }).characters.map(({ x }) => x),
    );
    expect(new Set(starts.map(([x]) => x)).size).toBeGreaterThan(3);
    expect(starts.every(([a = 0, b = 0]) => Math.abs(a - b) >= 250)).toBe(true);
  });

  it('draws the first turn and the wind from the seed', () => {
    const start = (seed: number) =>
      createMatch({
        mode: 'notem',
        mapId: 'test',
        seed,
        terrain: createTerrain(),
        spawns: [{ x: 100, y: 50, team: 0 }],
        players: createPlayers(1, 2),
      });
    expect(start(7)).toEqual(start(7));
    const matches = Array.from({ length: 20 }, (_, seed) => start(seed));
    expect(new Set(matches.map(({ activeId }) => activeId)).size).toBe(2);
    expect(new Set(matches.map(({ wind }) => wind)).size).toBeGreaterThan(10);
  });
});

describe('lying on the ground', () => {
  /** Ground that rises to the right by this share of the way. */
  const createHill = (rise: number): TTerrain => {
    const terrain = createTerrain();
    for (let x = 0; x < terrain.width; x++) {
      for (let y = 0; y < terrain.height; y++) {
        terrain.cells[y * terrain.width + x] =
          y < GROUND + (800 - x) * rise ? TERRAIN.AIR : TERRAIN.SOLID;
      }
    }
    return terrain;
  };
  const start = (rise: number) =>
    createMatch({
      mode: 'notem',
      mapId: 'test',
      seed: 1,
      terrain: createHill(rise),
      spawns: [400, 800].map((x) => ({ x, y: 50, team: 0 })),
      players: createPlayers(1, 2),
    });

  it('leans on the slope', () => {
    expect(start(0).characters.map(({ slope }) => slope)).toEqual([0, 0]);
    expect(start(0.25).characters.map(({ slope }) => slope)).toEqual([14, 14]);
    expect(start(-0.25).characters.map(({ slope }) => slope)).toEqual([-14, -14]);
  });

  it('leans further than 50 degrees where the ground does', () => {
    const [character] = start(1.75).characters;
    expect(character?.slope).toBeGreaterThan(57);
    expect(character?.slope).toBeLessThan(63);
  });

  it('lies across a dip and on a peak like a board', () => {
    const slopeOn = (heightAt: (across: number) => number) => {
      const terrain = createTerrain();
      for (let x = 350; x < 450; x++) {
        for (let y = 0; y < terrain.height; y++) {
          const isAir = y < GROUND - Math.round(heightAt(x - 400));
          terrain.cells[y * terrain.width + x] = isAir ? TERRAIN.AIR : TERRAIN.SOLID;
        }
      }
      return findSlope(terrain, { x: 400, y: GROUND });
    };
    expect(slopeOn((across) => Math.abs(across))).toBe(0);
    expect(slopeOn((across) => -Math.abs(across))).toBe(0);
    // One end on a ledge, the other on the ground.
    expect(slopeOn((across) => (across > 5 ? 9 : 0))).toBeGreaterThan(20);
    expect(slopeOn((across) => (across < 0 ? across : 0))).toBe(23);
  });

  it('turns what the weapon can aim at with the slope', () => {
    const [weapon] = WEAPONS;
    if (!weapon) throw new Error('No weapons');
    // Measured in the original: up a slope of 24 and down it.
    expect(getElevations(weapon, 24, 1)).toEqual([49, 79]);
    expect(getElevations(weapon, 24, -1)).toEqual([1, 31]);

    const canShoot = (facing: 1 | -1, angle: number) =>
      applyAction({ ...start(0.25), activeId: 'p0' }, createHill(0.25), {
        type: 'shoot',
        facing,
        angle,
        power: 0.1,
      }).ok;
    expect([38, 39, 69, 70].map((angle) => canShoot(1, angle))).toEqual([false, true, true, false]);
    expect([138, 139, 169, 170].map((angle) => canShoot(-1, angle))).toEqual([
      false,
      true,
      true,
      false,
    ]);
  });
});

describe('shooting', () => {
  it('drops a shot without any power right where the shooter is', () => {
    const terrain = createTerrain();
    const shot = expectOk(
      applyAction(leanFor(startMatch(terrain, 1, 2), 45), terrain, shootAt(45, 0)),
    );
    const explosion = shot.events.find(({ type }) => type === 'explode');
    expect(explosion).toBeDefined();
    if (explosion?.type === 'explode') expect(Math.abs(explosion.crater.x - 400)).toBeLessThan(60);
  });

  it('gives the same result for the same input, without changing the given state', () => {
    const [first, second] = [createTerrain(), createTerrain()];
    const state = arm(startMatch(first, 1, 2), 'bee');
    const before = JSON.stringify(state);
    const result = play(state, first, shootAt(60, 0.35));
    expect(play(state, second, shootAt(60, 0.35))).toEqual(result);
    expect(hasSameCells(second, first)).toBe(true);
    expect(JSON.stringify(state)).toBe(before);
  });

  it('crosses about two screens with 65 power at 45 degrees', () => {
    const terrain = createTerrain(3000);
    const { state } = play(startMatch(terrain, 1, 2), terrain, shootAt(45, 0.65));
    expect((state.craters[0]?.x ?? 0) - 400).toBeGreaterThan(2048);
    expect((state.craters[0]?.x ?? 0) - 400).toBeLessThan(2200);
  });

  it('leaves the terrain with exactly the craters of the state', () => {
    const terrain = createTerrain();
    const { state } = play(arm(startMatch(terrain, 1, 2), 'fan'), terrain, shootAt(45, 0.4));
    const rebuilt = createTerrain();
    for (const crater of state.craters) applyCrater(rebuilt, crater);
    expect(state.craters).toHaveLength(3);
    expect(hasSameCells(rebuilt, terrain)).toBe(true);
    expect(hasSameCells(rebuilt, createTerrain())).toBe(false);
  });

  it('breaks destructible ground only', () => {
    const terrain = createTerrain();
    applyCrater(terrain, {
      art: 'cannon',
      x: 300,
      y: 570,
      radiusX: 40,
      radiusY: 40,
      lift: 0,
      fade: 0.45,
    });
    expect(terrain.cells[575 * terrain.width + 300]).toBe(TERRAIN.AIR);
    expect(terrain.cells[585 * terrain.width + 300]).toBe(TERRAIN.SOLID);
  });

  it('is pushed by the wind', () => {
    const land = (wind: number) => {
      const terrain = createTerrain();
      const state = { ...startMatch(terrain, 1, 2), wind };
      return play(state, terrain, shootAt(70, 0.4)).state.craters[0]?.x ?? NaN;
    };
    expect(land(-5)).toBeLessThan(land(0));
    expect(land(0)).toBeLessThan(land(5));
  });

  it('hits a body in its way, and hurts less further away', () => {
    const terrain = createTerrain();
    const state = startMatch(terrain, 1, 2);
    const [shooter, target] = state.characters;
    if (!shooter || !target) throw new Error('No characters');
    const characters = [
      shooter,
      target,
      { ...target, id: 'near', x: target.x + 40 },
      { ...target, id: 'far', x: target.x + 70 },
      { ...target, id: 'safe', x: target.x + 300 },
    ];
    const result = play({ ...state, characters }, terrain, shootAt(0, 1));
    const lost = ['p1', 'near', 'far', 'safe'].map(
      (id) => MAX_HEALTH - findCharacter(result.state, id).health,
    );
    expect(lost[0]).toBe(161);
    expect(lost[1]).toBeLessThan(161);
    expect(lost[2]).toBeLessThan(lost[1] ?? 0);
    expect(lost[2]).toBeGreaterThan(0);
    expect(lost[3]).toBe(0);
  });

  it('hurts less with a weapon that defends well', () => {
    const lost = (weaponId: string) => {
      const terrain = createTerrain();
      const state = startMatch(terrain, 1, 2);
      const characters = state.characters.map((c) => (c.id === 'p1' ? { ...c, weaponId } : c));
      const result = play({ ...state, characters }, terrain, shootAt(0, 1));
      return MAX_HEALTH - findCharacter(result.state, 'p1').health;
    };
    expect([lost('paper'), lost('cannon'), lost('gun')]).toEqual([158, 161, 143]);
  });

  it('comes down on the shooter when fired straight up', () => {
    const terrain = createTerrain();
    const { state } = play(startMatch(terrain, 1, 2), terrain, shootAt(90, 0.5));
    expect(findCharacter(state, 'p0').health).toBe(MAX_HEALTH - 162);
  });

  it('drops characters into the hole, and out of a map with no floor', () => {
    const solid = createTerrain();
    const landed = play(startMatch(solid, 1, 2), solid, shootAt(90, 0));
    expect(findCharacter(landed.state, 'p0').y).toBeGreaterThan(GROUND);
    expect(landed.state.winner).toBeUndefined();

    const open = createTerrain(1600, GROUND + 30, TERRAIN.DESTRUCTIBLE);
    // Just past its own body, which would keep the hole off the ground.
    const { state, events } = play(startMatch(open, 1, 2), open, shootAt(80, 0.12));
    expect(findCharacter(state, 'p0').health).toBe(0);
    expect(events.map(({ type }) => type)).toEqual([
      'shoot',
      'missile',
      'explode',
      'damage',
      'fall',
      'death',
      'end',
    ]);
    expect(state.winner).toBe(2);
  });

  it('lets them fall at once, out of the way of the next volley', () => {
    const terrain = createTerrain();
    const state = startMatch(terrain, 1, 2);
    const characters = state.characters.map((c) =>
      c.id === 'p0' ? { ...c, usedItems: ['triple'] } : c,
    );
    const { events } = play({ ...state, characters }, terrain, shootAt(90, 0));
    const blasts = events.flatMap((e) => (e.type === 'explode' ? [e] : []));
    const falls = events.flatMap((e) => (e.type === 'fall' && e.id === 'p0' ? [e] : []));
    expect(blasts).toHaveLength(3);
    expect(falls[0]?.at).toBe(blasts[0]?.at);
  });
});

describe('walking', () => {
  const walk = (distance: number): TMatchAction => ({ type: 'move', direction: 1, distance });

  it('only turns around without a distance, even without stamina', () => {
    const terrain = createTerrain();
    const { state } = play(startMatch(terrain, 1, 2), terrain, walk(1000));
    const [before] = state.characters.filter(({ id }) => id === 'p0');
    const turned = play(state, terrain, { type: 'move', direction: -1, distance: 0 });
    expect(turned.events).toEqual([]);
    expect(turned.state.characters.find(({ id }) => id === 'p0')).toEqual({
      ...before,
      facing: -1,
    });
  });

  it('keeps the turn, and stops when the stamina is gone', () => {
    const terrain = createTerrain();
    const { state } = play(startMatch(terrain, 1, 2), terrain, walk(100));
    expect(state.activeId).toBe('p0');
    const tired = play(state, terrain, walk(1000)).state;
    expect(findCharacter(tired, 'p0')).toMatchObject({ x: 525, y: GROUND, stamina: 0 });
    expect(applyAction(tired, terrain, walk(1)).ok).toBe(false);
  });

  it('goes further with a weapon that is easy to carry', () => {
    const walked = (weaponId: string) => {
      const state = arm(startMatch(createTerrain(), 1, 2), weaponId);
      const second = play(state, createTerrain(), PASS).state;
      return findCharacter(second, 'p1').stamina;
    };
    expect([walked('cannon'), walked('dynamite'), walked('thunder')]).toEqual([125, 150, 300]);
  });

  it.each([
    { name: 'climbs a slope of 45 degrees', heightAt: (across: number) => across, walked: 100 },
    { name: 'steps over a ledge', heightAt: () => 14, walked: 100 },
    { name: 'stops at a low wall', heightAt: () => 18, walked: 19 },
    { name: 'stops at a wall', heightAt: () => 80, walked: 7 },
    { name: 'stops at a steep slope', heightAt: (across: number) => across * 3, walked: 18 },
  ])('$name', ({ heightAt, walked }) => {
    const terrain = createTerrain();
    for (let x = 420; x < 550; x++) {
      for (let y = GROUND - heightAt(x - 420); y < GROUND; y++) {
        terrain.cells[y * terrain.width + x] = TERRAIN.SOLID;
      }
    }
    let state = startMatch(terrain, 1, 2);
    // A pixel at a time must not get further than one long walk.
    for (let step = 0; step < 100; step++) state = play(state, terrain, walk(1)).state;
    expect(findCharacter(state, 'p0').x).toBe(400 + walked);
  });

  it.each([
    { id: 'cannon', deep: 41 },
    { id: 'gravitydagger', deep: 57 },
  ])('gets out of a hole of the $id, whose sides hold the body up', ({ id, deep }) => {
    const terrain = createTerrain();
    const weapon = WEAPONS.find((one) => one.id === id);
    if (!weapon) throw new Error(`No ${id}`);
    applyCrater(terrain, { ...weapon.crater, art: '', x: 400, y: GROUND });
    expect(isGround(terrain, 400, GROUND + deep - 1)).toBe(false);
    expect(isGround(terrain, 400, GROUND + deep)).toBe(true);
    const state = startMatch(terrain, 1, 2);
    const characters = state.characters.map((c) =>
      c.id === 'p0' ? { ...c, y: GROUND + deep } : c,
    );
    const { state: after } = play({ ...state, characters }, terrain, walk(125));
    expect(findCharacter(after, 'p0')).toMatchObject({ x: 525, y: GROUND });
  });

  it('dies walking into a bottomless hole, which ends the turn', () => {
    const terrain = createTerrain();
    for (let y = 0; y < terrain.height; y++) {
      terrain.cells.fill(TERRAIN.AIR, y * terrain.width + 420, y * terrain.width + 460);
    }
    const { state } = play(startMatch(terrain, 1, 2, 1), terrain, walk(100));
    expect(findCharacter(state, 'p0')).toMatchObject({ health: 0, isSuicide: true });
    expect(state.winner).toBeUndefined();
    expect(state.activeId).toBe('p1');
  });
});

describe('turns', () => {
  const listTurns = (state: TMatchState, count: number) => {
    const terrain = createTerrain();
    const turns: string[] = [];
    for (let turn = 0; turn < count; turn++) {
      state = play(state, terrain, PASS).state;
      turns.push(state.activeId);
    }
    return turns;
  };

  it('alternates teams and goes round the members of each', () => {
    const state = startMatch(createTerrain(), 1, 1, 2, 2, 2);
    expect(listTurns(state, 7)).toEqual(['p2', 'p1', 'p3', 'p0', 'p4', 'p1', 'p2']);
  });

  it('changes the wind by at most 2 a turn, and never past the strongest', () => {
    const terrain = createTerrain();
    let state = { ...startMatch(terrain, 1, 2), wind: 4.8 };
    const winds = [state.wind];
    for (let turn = 0; turn < 60; turn++) {
      state = expectOk(applyAction(state, terrain, PASS)).state;
      winds.push(state.wind);
    }
    const changes = winds.slice(1).map((wind, index) => Math.abs(wind - (winds[index] ?? 0)));
    expect(Math.max(...changes)).toBeCloseTo(2);
    expect(Math.max(...winds.map(Math.abs))).toBeLessThanOrEqual(5);
    expect(new Set(winds).size).toBeGreaterThan(5);
  });

  it("remembers the wind of each one's own last turn", () => {
    const terrain = createTerrain();
    const first = { ...startMatch(terrain, 1, 1, 2), wind: 1.5 };
    const second = play(first, terrain, PASS).state;
    const third = play(second, terrain, PASS).state;
    const getLast = (id: string) => third.characters.find((c) => c.id === id)?.lastWind;
    expect(getLast(first.activeId)).toBe(1.5);
    expect(getLast(second.activeId)).toBe(second.wind);
  });

  it('skips the dead', () => {
    const terrain = createTerrain();
    const state = startMatch(terrain, 1, 1, 2, 2);
    const { state: without } = expectOk(removePlayer(state, terrain, 'p2'));
    expect(listTurns(without, 4)).toEqual(['p3', 'p1', 'p3', 'p0']);
  });
});

describe('the end', () => {
  it('is a win for the team left, and nothing can be played after it', () => {
    const terrain = createTerrain();
    const { state, events } = expectOk(removePlayer(startMatch(terrain, 1, 2), terrain, 'p0'));
    expect(state.winner).toBe(2);
    expect(events.at(-1)).toMatchObject({ type: 'end', winner: 2 });
    expect(applyAction(state, terrain, PASS).ok).toBe(false);
    expect(removePlayer(state, terrain, 'p1').ok).toBe(false);
  });

  it('is a draw when the last of both teams die together', () => {
    const terrain = createTerrain();
    const state = startMatch(terrain, 1, 2);
    const characters = state.characters.map((c) => ({ ...c, x: 400, health: 10 }));
    const { state: after } = play({ ...state, characters }, terrain, shootAt(90, 0));
    expect(after.winner).toBe('draw');
  });

  it('hands over the turn when the active player leaves', () => {
    const terrain = createTerrain();
    const { state } = expectOk(removePlayer(startMatch(terrain, 1, 1, 2), terrain, 'p0'));
    expect(state.activeId).toBe('p2');
  });
});

it.each<TMatchAction>([
  { type: 'move', direction: 1, distance: -5 },
  { type: 'move', direction: 1, distance: NaN },
  { type: 'move', direction: 1, distance: Infinity },
  { type: 'move', direction: 3 as 1, distance: 5 },
  shootAt(NaN, 1),
  shootAt(24, 1),
  shootAt(56, 1),
  { ...shootAt(45, 1), facing: -1 } as TMatchAction,
  { ...shootAt(45, 1), facing: 0 } as unknown as TMatchAction,
  shootAt(45, NaN),
  shootAt(45, 1.1),
  shootAt(45, -0.1),
  { type: 'special' },
  { type: 'dance' } as unknown as TMatchAction,
])('rejects %o and changes nothing', (action) => {
  const terrain = createTerrain();
  const state = startMatch(terrain, 1, 2);
  expect(applyAction(state, terrain, action).ok).toBe(false);
  expect(hasSameCells(terrain, createTerrain())).toBe(true);
});

it('hits the body, which leans with the ground', () => {
  const [character] = startMatch(createTerrain(), 1, 2).characters;
  if (!character) throw new Error('No character');
  const body = { ...character, x: 500, y: 300, facing: 1 as const, slope: 0 };
  const touches = (x: number, y: number, change: Partial<typeof character> = {}) =>
    distanceToBody({ x: 500 + x, y: 300 + y }, { ...body, ...change }) === 0;
  expect([touches(21, -25), touches(-21, -25), touches(0, -46), touches(0, -48)]).toEqual([
    true,
    true,
    true,
    false,
  ]);
  // Uphill to the right by 45 degrees, its middle is to the left of the feet.
  expect([touches(-30, -30, { slope: 45 }), touches(-30, -30)]).toEqual([true, false]);
});

it('keeps its promises over 200 random actions', () => {
  const random = { seed: 42 };
  const pick = () => drawRandom(random);
  let terrain = createTerrain(1600, 600, TERRAIN.DESTRUCTIBLE);
  let state = startMatch(terrain, 1, 1, 2, 2);
  let finished = 0;
  for (let count = 0; count < 200; count++) {
    const weapon = WEAPONS[Math.floor(pick() * WEAPONS.length)];
    for (const character of state.characters) character.weaponId = weapon?.id ?? '';
    const action: TMatchAction =
      pick() < 0.3
        ? { type: 'move', direction: pick() < 0.5 ? -1 : 1, distance: 1 + pick() * 150 }
        : shootAt(pick() * 180, pick());
    if (action.type === 'shoot') state = leanFor(state, action.angle);
    const result = applyAction(state, terrain, action);
    if (!result.ok) {
      expect(result.reason).toBe('No stamina left');
      continue;
    }
    ({ state } = result);

    // JSON turns NaN and infinity into null, and drops nothing else here.
    expect(JSON.parse(JSON.stringify(result))).toEqual(result);
    expect(state.characters.every((c) => c.health >= 0 && c.x >= 0 && c.x < 1600)).toBe(true);
    const times = result.events.map(({ at }) => at);
    expect(times).toEqual([...times].sort((a, b) => a - b));
    if (state.winner) {
      finished++;
      terrain = createTerrain(1600, 600, TERRAIN.DESTRUCTIBLE);
      state = { ...startMatch(terrain, 1, 1, 2, 2), seed: count };
    } else {
      expect(findCharacter(state, state.activeId).health).toBeGreaterThan(0);
    }
  }
  expect(finished).toBeGreaterThan(0);
});

it('introduces the living from left to right, and not for ever', () => {
  const state = startMatch(createTerrain(), 1, 2, 1);
  const [first, second, third] = state.characters;
  if (!first || !second || !third) throw new Error('Nobody plays');
  const characters = [third, { ...second, health: 0 }, first];
  expect(introduce({ ...state, characters })).toEqual({
    type: 'intro',
    at: 0,
    ids: ['p0', 'p2'],
    duration: 2 * INTRO.each,
  });
  const crowd = Array.from({ length: 21 }, () => first);
  expect(introduce({ ...state, characters: crowd })).toMatchObject({ duration: INTRO.all });
});
