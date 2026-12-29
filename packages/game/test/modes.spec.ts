import { describe, expect, it } from 'vitest';

import {
  applyAction,
  countKills,
  createMatch,
  findLevel,
  ITEM_IDS,
  ITEM_SLOTS,
  MISSIONS,
  RANDOM_WEAPON,
  WEAPON_CHOICES,
  WEAPONS,
  type TMatchAction,
  type TMatchEvent,
  type TMatchState,
  type TTerrain,
} from '../src';
import { planShot } from '../src/items';
import { getAttackShare, getBonusShare, getExposedShare } from '../src/statuses';

import { createPlayers, createTerrain, expectOk, GROUND, leanFor, startMatch } from './helpers';

const SHOT: TMatchAction & { type: 'shoot' } = {
  type: 'shoot',
  facing: 1,
  angle: 45,
  power: 0.35,
};

describe('items', () => {
  const start = (items: string[], mode: 'item' | 'notem' = 'item') => {
    const terrain = createTerrain(3000);
    const state: TMatchState = { ...startMatch(terrain, 1, 2), mode };
    state.characters = state.characters.map((c) => ({ ...c, items: [...items] }));
    return { terrain, state };
  };
  const shoot = (items: string[], itemSlots: number[], action: Partial<typeof SHOT> = {}) => {
    const { terrain, state } = start(items);
    let current = state;
    for (const slot of itemSlots) {
      current = expectOk(applyAction(current, terrain, { type: 'use', slot })).state;
    }
    const shot = { ...SHOT, ...action };
    return expectOk(applyAction(leanFor(current, shot.angle), terrain, shot));
  };
  const missilesOf = ({ events }: ReturnType<typeof expectOk>) =>
    events.filter(({ type }) => type === 'missile');

  it.each([
    [['double'], 2],
    [['triple'], 3],
    [['triple_spread'], 3],
    [['plus1'], 2],
    [['plus2'], 3],
    [['plus2', 'plus1'], 4],
    [['double', 'triple'], 6],
    [['plus2', 'plus1', 'triple'], 12],
    [['triple', 'plus1', 'plus2'], 12],
    [['plus1', 'triple_spread'], 6],
    [['plus2', 'plus1', 'triple_spread'], 12],
  ])('fires more missiles with %j', (items, count) => {
    const result = shoot(items, [...items.keys()]);
    expect(missilesOf(result)).toHaveLength(count);
    expect(result.state.craters).toHaveLength(count);
  });

  it('multiplies the missiles of a weapon that has several', () => {
    const { terrain, state } = start(['double']);
    for (const character of state.characters) character.weaponId = 'fan';
    const { state: next } = expectOk(applyAction(state, terrain, { type: 'use', slot: 0 }));
    expect(missilesOf(expectOk(applyAction(next, terrain, SHOT)))).toHaveLength(6);
  });

  it.each([
    [1000, [true, true]],
    [1, [true, false]],
  ])('guides no missile to who is already dead (health %i)', (health, isTurned) => {
    const { terrain, state } = start(['guided', 'plus1']);
    for (const character of state.characters) character.usedItems = ['guided', 'plus1'];
    const target = state.characters.find(({ id }) => id === 'p1');
    if (!target) throw new Error('A match needs a target');
    target.health = health;
    // About 110 pixels too far without a guide.
    const far = { ...SHOT, angle: 60, power: 0.27 };
    const { craters } = expectOk(applyAction(leanFor(state, 60), terrain, far)).state;
    expect(craters.map(({ x }) => Math.abs(x - target.x) < 40)).toEqual(isTurned);
  });

  it('repeats the whole volley, not only its first missile', () => {
    const result = shoot(['plus1', 'triple_spread'], [0, 1]);
    const starts = missilesOf(result).map(({ at }) => at);
    expect(starts.sort((a, b) => a - b)).toEqual([700, 700, 700, 1700, 1700, 1700]);
  });

  it.each([
    [['triple_spread'], 1],
    [['triple_spread', 'plus2'], 3],
  ])('limits what each volley of %j does, not all of them together', (items, volleys) => {
    const { terrain, state } = start([]);
    const shooter = state.characters.find(({ id }) => id === state.activeId);
    if (!shooter) throw new Error('A match needs a shooter');
    Object.assign(shooter, { health: 30000, usedItems: items });
    state.wind = 0;
    const up = { ...SHOT, angle: 90, power: 0.2 };
    const { events } = expectOk(applyAction(leanFor(state, 90), terrain, up));
    const lost = events.reduce(
      (sum, event) =>
        event.type === 'damage' && event.id === shooter.id ? sum + event.amount : sum,
      0,
    );
    expect(lost).toBeGreaterThan(400 * volleys);
    expect(lost).toBeLessThan(470 * volleys);
  });

  it('spreads an x3 by 4 degrees, the lower shots with more force', () => {
    const [shooter] = start([]).state.characters;
    const [weapon] = WEAPONS;
    if (!shooter || !weapon) throw new Error('A match needs a shooter and a weapon');
    const { missiles } = planShot({ ...shooter, usedItems: ['triple_spread'] }, weapon);
    expect(missiles.map(({ offset, extraPower }) => [offset, extraPower])).toEqual([
      [-4, 0.03],
      [0, 0],
      [4, -0.03],
    ]);
  });

  it.each(['plus2', 'triple'])('waits before each shot of %s, and raises the weapon', (item) => {
    const result = shoot([item], [0]);
    expect(missilesOf(result).map(({ at }) => at)).toEqual([700, 1700, 2700]);
    const raised = result.events.filter(({ type }) => type === 'shoot');
    expect(raised.map(({ at }) => at)).toEqual([0, 1000, 2000]);
  });

  it.each([
    [[], 'bee', 1, 60],
    [['nuclear'], 'nuclear', 1, 110],
    [['power'], 'bee-power', 1, 63],
    [['nuclear', 'power'], 'nuclear-power', 1, 125],
    [['nuclear', 'double'], 'nuclear', 2, 110],
  ])(
    'fires a nuke, or the stronger missile of the weapon, for %j',
    (items, weaponId, count, radiusX) => {
      const { terrain, state } = start(items);
      let current = state;
      for (const character of current.characters) character.weaponId = 'bee';
      for (const slot of items.keys()) {
        current = expectOk(applyAction(current, terrain, { type: 'use', slot })).state;
      }
      const result = expectOk(applyAction(current, terrain, SHOT));
      const missiles = missilesOf(result);
      expect(missiles).toHaveLength(count);
      for (const missile of missiles) expect(missile).toMatchObject({ weaponId, isSpecial: false });
      expect(result.state.craters[0]).toMatchObject({ art: weaponId, radiusX });
      expect(result.events.find(({ type }) => type === 'shoot')).toMatchObject({ weaponId });
    },
  );

  it('hurts more with a damage item', () => {
    // Straight up comes down on the shooter.
    const hurt = (itemSlots: number[]) =>
      shoot(['damage50'], itemSlots, { angle: 90, power: 0.3 }).events.find(
        ({ type }) => type === 'damage',
      );
    expect(hurt([])).toMatchObject({ amount: 162 });
    expect(hurt([0])).toMatchObject({ amount: 244 });
  });

  it('takes an item out of its slot at once, for this turn only', () => {
    const { terrain, state } = start(['double', 'power']);
    const { state: used } = expectOk(applyAction(state, terrain, { type: 'use', slot: 0 }));
    const find = ({ characters }: TMatchState) => characters.find(({ id }) => id === 'p0');
    expect(find(used)).toMatchObject({ items: [null, 'power'], usedItems: ['double'] });
    for (const slot of [0, 2, -1, 0.5]) {
      expect(applyAction(used, terrain, { type: 'use', slot }).ok).toBe(false);
    }
    const { state: passed } = expectOk(applyAction(used, terrain, { type: 'pass' }));
    expect(find(passed)).toMatchObject({ items: [null, 'power'], usedItems: [] });
  });

  it('can be thrown away, which keeps the turn and changes no shot', () => {
    const { terrain, state } = start(['double', 'power']);
    const { state: dropped, events } = expectOk(
      applyAction(state, terrain, { type: 'drop', slot: 0 }),
    );
    expect(events).toEqual([]);
    expect(dropped.activeId).toBe('p0');
    expect(dropped.characters[0]).toMatchObject({ items: [null, 'power'], usedItems: [] });
    for (const slot of [0, 2, -1]) {
      expect(applyAction(dropped, terrain, { type: 'drop', slot }).ok).toBe(false);
    }
  });

  it('puts what it catches in the first empty slot', () => {
    const { terrain, state } = start(['double', 'power']);
    const { state: used } = expectOk(applyAction(state, terrain, { type: 'use', slot: 0 }));
    used.boxes = [{ id: 7, x: 450, y: GROUND - 95 }];
    const { state: next } = expectOk(applyAction(used, terrain, SHOT));
    const items = next.characters.find(({ id }) => id === 'p0')?.items;
    expect(items).toEqual([expect.any(String), 'power']);
  });

  it('gives what is in a box the missile touches, as long as there is room', () => {
    const { terrain, state } = start([]);
    // The muzzle is 45 above the feet, and the shot leaves at 45 degrees.
    state.boxes = [
      { id: 7, x: 450, y: GROUND - 95 },
      { id: 8, x: 450, y: 0 },
    ];
    const { state: next, events } = expectOk(applyAction(state, terrain, SHOT));
    const caught = events.find(({ type }) => type === 'catch');
    expect(caught).toMatchObject({ boxId: 7, id: 'p0' });
    expect(next.boxes.map(({ id }) => id)).toContain(8);
    expect(next.boxes.map(({ id }) => id)).not.toContain(7);
    const items = next.characters.find(({ id }) => id === 'p0')?.items ?? [];
    expect(items).toHaveLength(1);
    expect(ITEM_IDS).toContain(items[0]);

    const full = start(Array.from({ length: ITEM_SLOTS }, () => 'power'));
    full.state.boxes = [{ id: 7, x: 450, y: GROUND - 95 }];
    const { state: after } = expectOk(applyAction(full.state, full.terrain, SHOT));
    expect(after.characters.find(({ id }) => id === 'p0')?.items).toHaveLength(ITEM_SLOTS);
  });

  it('fills the gauge of the team instead in the mode without items', () => {
    const { terrain, state } = start([], 'notem');
    state.boxes = [{ id: 7, x: 450, y: GROUND - 95 }];
    const { state: next } = expectOk(applyAction(state, terrain, SHOT));
    expect(next.gauges).toEqual({ 1: 50, 2: 0 });
    expect(next.characters.every(({ items }) => items.length === 0)).toBe(true);
  });

  it('fills the gauge by how well the first hit of a shot lands, not by its damage', () => {
    const { terrain, state } = start([], 'notem');
    const shooter = state.characters.find(({ id }) => id === 'p0');
    // A direct hit with one volley, and with three.
    const gains = [[], ['plus2']].map((usedItems) => {
      const characters = state.characters.map((c) =>
        c === shooter ? { ...c, usedItems } : { ...c, x: 1020, health: 9000, maxHealth: 9000 },
      );
      const ground = { ...terrain, cells: terrain.cells.slice() };
      const result = expectOk(applyAction({ ...state, characters }, ground, SHOT));
      const hits = result.events.filter(({ type }) => type === 'damage').length;
      return { hits, gauge: result.state.gauges[1] };
    });
    expect(gains[0]?.hits).toBe(1);
    expect(gains[1]?.hits).toBeGreaterThan(1);
    expect(gains[0]?.gauge).toBeGreaterThan(0);
    expect(gains[0]?.gauge).toBeLessThanOrEqual(20);
    expect(gains[1]?.gauge).toBe(gains[0]?.gauge);
  });

  it('betters every shot of a team by its gauge, which is never used up', () => {
    const { terrain, state } = start([], 'notem');
    const pass: TMatchAction = { type: 'pass' };
    const atTurnOf2 = (gauge: number) =>
      expectOk(applyAction({ ...state, gauges: { 1: 0, 2: gauge } }, terrain, pass)).state;
    const getUsed = ({ characters, activeId }: TMatchState) =>
      characters.find(({ id }) => id === activeId)?.usedItems;
    expect(getUsed(atTurnOf2(99))).toEqual([]);
    expect(getUsed(atTurnOf2(100))).toEqual(['damage30']);
    expect(getUsed(atTurnOf2(300))).toEqual(['plus2']);
    expect(getUsed(atTurnOf2(400))).toEqual(['plus2', 'triple_spread']);
    // 3 volleys, each of 3.
    const strongest = expectOk(applyAction(atTurnOf2(400), terrain, SHOT)).events;
    expect(strongest.filter(({ type }) => type === 'missile')).toHaveLength(9);

    const armed = atTurnOf2(250);
    const { state: next, events } = expectOk(applyAction(armed, terrain, SHOT));
    expect(events.filter(({ type }) => type === 'missile')).toHaveLength(2);
    expect(next.gauges[2]).toBeGreaterThanOrEqual(250);
    expect(getUsed(next)).toEqual([]);
    const again = expectOk(applyAction(next, terrain, pass)).state;
    expect(getUsed(again)).toEqual(getUsed(armed));
  });

  it('hangs boxes where the active character can shoot, not over a head', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const terrain = createTerrain(3000);
      const { characters, activeId, boxes } = createMatch({
        mode: 'item',
        mapId: 'test',
        seed,
        terrain,
        spawns: [600, 1800].map((x) => ({ x, y: 50, team: 0 })),
        players: createPlayers(1, 2),
      });
      const shooter = characters.find(({ id }) => id === activeId);
      const facing = shooter?.x === 600 ? 1 : -1;
      expect(boxes).toHaveLength(3);
      for (const { x, y } of boxes) {
        const ahead = (x - (shooter?.x ?? 0)) * facing;
        expect(ahead).toBeGreaterThan(200);
        expect(ahead).toBeLessThan(1000);
        // No higher than the steepest shot, and off the ground.
        expect(GROUND - y).toBeGreaterThan(40);
        expect(GROUND - y).toBeLessThan(500);
      }
    }
  });

  it('leaves a box on the way of each shot, however steep, on the map', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const { terrain, state } = start([]);
      const characters = state.characters.map((c) => (c.id === 'p0' ? { ...c, slope: 30 } : c));
      const steep = { ...SHOT, angle: 82, power: 1 };
      const result = applyAction({ ...state, characters, seed }, terrain, steep);
      const { state: next, events } = expectOk(result);
      const path = events.flatMap((event) => (event.type === 'missile' ? event.path : []));
      expect(Math.min(...path.map(({ y }) => y))).toBeLessThan(0);
      const [box, ...others] = next.boxes;
      expect(others).toEqual([]);
      const { x = NaN, y = NaN } = box ?? {};
      expect(y).toBeGreaterThanOrEqual(0);
      expect(Math.min(...path.map((p) => Math.hypot(p.x - x, p.y - y)))).toBeLessThan(1);
    }
  });

  it('leaves none without a shot, and never too many', () => {
    const { terrain, state } = start([]);
    expect(expectOk(applyAction(state, terrain, { type: 'pass' })).state.boxes).toEqual([]);
    const boxes = Array.from({ length: 10 }, (_, id) => ({ id, x: 2000, y: 0 }));
    const { state: full } = expectOk(applyAction({ ...state, boxes }, terrain, SHOT));
    expect(full.boxes).toHaveLength(10);
  });
});

describe('scarecrow practice', () => {
  const start = (missionId = 'scarecrow1', players = 1, difficulty: 'easy' | 'hard' = 'easy') => {
    const terrain = createTerrain(2000);
    const state = createMatch({
      mode: 'mission',
      mission: { missionId, difficulty },
      mapId: 'test',
      seed: 3,
      terrain,
      spawns: [300, 500, 1600, 1800].map((x) => ({ x, y: 100, team: 0 })),
      players: createPlayers(...Array.from({ length: players }, () => 2 as const)),
    });
    return { terrain, state };
  };
  const monstersOf = ({ characters }: TMatchState) => characters.filter((c) => c.monsterId);
  const kill = (state: TMatchState, count: number): TMatchState => {
    const doomed = new Set(monstersOf(state).slice(0, count));
    const characters = state.characters.map((c) => (doomed.has(c) ? { ...c, health: 0 } : c));
    return { ...state, characters };
  };
  const pass = (state: TMatchState, terrain: ReturnType<typeof createTerrain>) =>
    expectOk(applyAction(state, terrain, { type: 'pass' }));

  it('starts with the first level, on the ground, in range', () => {
    const { state } = start();
    const monsters = monstersOf(state);
    expect(monsters).toHaveLength(25);
    for (const { x, y, health, team } of monsters) {
      expect(x).toBeGreaterThanOrEqual(600);
      expect(x).toBeLessThanOrEqual(1400);
      expect([y, health, team]).toEqual([GROUND, 100, 1]);
    }
    expect(state.mission?.turnsLeft).toBe(40);
  });

  it('hangs the boxes towards the scarecrows, not on top of each other', () => {
    const { boxes, characters } = start().state;
    expect(boxes).toHaveLength(3);
    for (const box of boxes) {
      expect(Math.abs(box.x - (characters[0]?.x ?? 0))).toBeGreaterThan(50);
      for (const other of boxes.filter(({ id }) => id !== box.id)) {
        expect(Math.hypot(box.x - other.x, box.y - other.y)).toBeGreaterThan(50);
      }
    }
  });

  it('gives more turns to more players, and fewer when it is hard', () => {
    expect(start('scarecrow1', 3).state.mission?.turnsLeft).toBe(50);
    expect(start('scarecrow1', 1, 'hard').state.mission?.turnsLeft).toBe(32);
  });

  it('gives turns to players only', () => {
    const { terrain, state } = start('scarecrow1', 2);
    const second = pass(state, terrain).state;
    const third = pass(second, terrain).state;
    expect([state, second, third].map(({ activeId }) => activeId).toString()).toMatch(
      /^(p0,p1,p0|p1,p0,p1)$/,
    );
    // Passing costs no turn of the level.
    expect(third.mission?.turnsLeft).toBe(45);
  });

  it('goes through the levels as the goals are reached, and is won after the last', () => {
    const { terrain, state } = start();
    const levels = MISSIONS.scarecrow1?.levels ?? [];
    let current = state;
    for (const { goal, count, monsterId } of levels) {
      expect(monstersOf(current)).toHaveLength(count);
      expect(monstersOf(current)[0]?.monsterId).toBe(monsterId);
      expect(countKills(pass(kill(current, goal - 1), terrain).state)).toBe(goal - 1);
      current = pass(kill(current, goal), terrain).state;
    }
    expect(current.winner).toBe(2);
  });

  it('is lost when the turns run out', () => {
    const { terrain, state } = start();
    if (state.mission) state.mission.turnsLeft = 2;
    const miss: TMatchAction = { ...SHOT, power: 0 };
    const between = expectOk(applyAction(state, terrain, miss)).state;
    expect(between.mission?.turnsLeft).toBe(1);
    expect(pass(between, terrain).state.winner).toBeUndefined();
    expect(expectOk(applyAction(leanFor(between, 45), terrain, miss)).state.winner).toBe(1);
  });

  it('is won by a last shot that takes the last player along, which loses any other level', () => {
    const { terrain, state } = start();
    const endAt = (level: number) => {
      const goal = MISSIONS.scarecrow1?.levels[level - 1]?.goal ?? 0;
      const dead = kill(state, goal);
      const characters = dead.characters.map((c) => (c.monsterId ? c : { ...c, health: 1 }));
      const mission = state.mission && { ...state.mission, level };
      const last: TMatchAction = { ...SHOT, power: 0 };
      return expectOk(applyAction({ ...dead, characters, mission }, terrain, last)).state;
    };
    const lost = endAt(1);
    expect(lost.characters.some((c) => !c.monsterId && c.health > 0)).toBe(false);
    expect(lost.winner).toBe(1);
    expect(endAt(4).winner).toBe(2);
  });

  it('lets the leader jump after every shot, but not after a pass', () => {
    const { terrain, state } = start('scarecrow2');
    if (state.mission) state.mission.level = 5;
    for (const monster of monstersOf(state)) monster.monsterId = 'monster_scarecrow_09';
    const listWalks = (events: { type: string }[]) => events.filter(({ type }) => type === 'walk');
    expect(listWalks(pass(state, terrain).events)).toHaveLength(0);
    const shot = expectOk(applyAction(state, terrain, { ...SHOT, power: 0 }));
    expect(listWalks(shot.events).length).toBeGreaterThan(0);
  });

  it('makes a scarecrow that survives a hit jump away, within its range', () => {
    const { terrain, state } = start('scarecrow2');
    const action: TMatchAction = { ...SHOT, power: 0.35 };
    const active = state.characters.find(({ id }) => id === state.activeId);
    if (!active) throw new Error('Nobody plays');
    active.x = 400;
    state.wind = 0;
    const { events, state: next } = expectOk(applyAction(state, terrain, action));
    const hit = events.filter(({ type }) => type === 'damage').map((e) => 'id' in e && e.id);
    expect(hit.length).toBeGreaterThan(0);
    const walks = events.flatMap((event) => (event.type === 'walk' ? [event] : []));
    expect(walks.length).toBeGreaterThan(0);
    for (const { id, path } of walks) {
      expect(hit).toContain(id);
      const [from, to] = [path[0], path.at(-1)];
      // 200 to 300 to the right, times 0.8, unless the range ends.
      expect((to?.x ?? 0) - (from?.x ?? 0)).toBeGreaterThan(0);
      expect(to?.x).toBeLessThanOrEqual(1400);
      expect(next.characters.find((c) => c.id === id)?.x).toBe(to?.x);
    }
  });

  it('has art and turns for every level', () => {
    for (const missionId of Object.keys(MISSIONS)) {
      for (let level = 1; level <= (MISSIONS[missionId]?.levels.length ?? 0); level++) {
        expect(findLevel({ missionId, level })?.turns).toBeGreaterThan(0);
      }
    }
  });
});

describe('special shots', () => {
  const start = (charge: number) => {
    const terrain = createTerrain(3000);
    const state = startMatch(terrain, 1, 2);
    state.characters = state.characters.map((c) => ({ ...c, charge }));
    return { terrain, state };
  };
  const useSpecial = (state: TMatchState, terrain: TTerrain) =>
    expectOk(applyAction(state, terrain, { type: 'special' })).state;
  const chargeOf = (state: TMatchState) => state.characters.find(({ id }) => id === 'p0')?.charge;

  it('need a full charge, use it up, and dig their own hole', () => {
    const early = start(99);
    expect(applyAction(early.state, early.terrain, { type: 'special' }).ok).toBe(false);
    const { terrain, state } = start(100);
    const armed = expectOk(applyAction(state, terrain, { type: 'special' }));
    expect(armed.events).toEqual([{ type: 'use', at: 0, id: 'p0', itemId: 'special' }]);
    expect(chargeOf(armed.state)).toBe(0);
    expect(applyAction(armed.state, terrain, { type: 'special' }).ok).toBe(false);
    const { state: next, events } = expectOk(applyAction(armed.state, terrain, SHOT));
    expect(next.craters[0]).toMatchObject({ art: 'cannon-special', radiusX: 95, radiusY: 68 });
    expect(events.slice(0, 3)).toMatchObject([
      { type: 'special', duration: 2500 },
      { type: 'shoot', at: 2500, kind: 'special', duration: 700 },
      { type: 'missile', at: 3200, isSpecial: true },
    ]);
  });

  const fire = (weaponId: string, action: TMatchAction, isSpecial: boolean) => {
    const { terrain, state } = start(100);
    for (const character of state.characters) character.weaponId = weaponId;
    const armed = isSpecial ? useSpecial(state, terrain) : state;
    const leaning = action.type === 'shoot' ? leanFor(armed, action.angle) : armed;
    return expectOk(applyAction(leaning, terrain, action));
  };
  it.each([
    ['fan', false, [0, 30, 60]],
    ['fan', true, [0, 30, 60, 90, 120]],
    ['gun', true, [0, 60, 120, 180]],
    ['dynamite', true, [0, 30, 60, 90, 120, 150, 180]],
    ['flyingdagger', true, [0, 0, 0]],
    ['bee', true, [0]],
  ])('fire the volley of the %s (special: %s)', (weaponId, isSpecial, delays) => {
    const { events } = fire(weaponId, SHOT, isSpecial);
    const times = events.filter(({ type }) => type === 'missile').map(({ at }) => at);
    expect(times.map((at) => at - (times[0] ?? 0)).sort((a, b) => a - b)).toEqual(delays);
  });

  it.each([
    [false, ['fan-2', 'fan-3', 'fan-4']],
    [true, ['fan-0', 'fan-1', 'fan-2', 'fan-3', 'fan-4']],
  ])('throw fans that differ, each with its own hole (special: %s)', (isSpecial, fans) => {
    const { events } = fire('fan', SHOT, isSpecial);
    const thrown = events.flatMap((e) => (e.type === 'missile' ? [e] : []));
    expect(thrown.sort((a, b) => a.at - b.at).map(({ weaponId }) => weaponId)).toEqual(fans);
    for (const event of events) {
      if (event.type !== 'explode') continue;
      const { weaponId } = thrown.find(({ missile }) => missile === event.missile) ?? {};
      expect(event.crater.art).toBe(weaponId);
    }
  });

  it('keep their missiles with a nuke, which only makes them hurt more', () => {
    const shootWith = (usedItems: string[]) => {
      const { terrain, state } = start(100);
      state.characters = state.characters.map((c) => ({ ...c, weaponId: 'gun', usedItems }));
      const { events } = expectOk(
        applyAction(leanFor(useSpecial(state, terrain), 0), terrain, {
          ...SHOT,
          angle: 0,
          power: 1,
        }),
      );
      const missiles = events.flatMap((event) => (event.type === 'missile' ? [event] : []));
      expect(missiles).toHaveLength(4);
      for (const missile of missiles) {
        expect(missile).toMatchObject({ weaponId: 'gun', isSpecial: true });
      }
      const damage = events.find(({ type }) => type === 'damage');
      return damage?.type === 'damage' ? damage.amount : 0;
    };
    expect(shootWith([])).toBe(91);
    expect(shootWith(['nuclear'])).toBe(137);
  });

  it('turn to an enemy near their way with the crossbow', () => {
    // About 110 pixels too far for the one 200 pixels away.
    const far: TMatchAction = { ...SHOT, angle: 60, power: 0.27 };
    const hit = (action: TMatchAction, isSpecial: boolean) =>
      fire('crossbow', action, isSpecial).events.flatMap((event) =>
        event.type === 'damage' ? [event.id] : [],
      );
    expect(hit(far, false)).toEqual([]);
    expect(hit(far, true)).toEqual(['p1']);
    // One that never comes near is not turned.
    expect(hit({ ...far, power: 0.6 }, true)).toEqual([]);
  });

  it('charge with turns, shots and damage to the other team, as measured in the original', () => {
    const { terrain, state } = start(0);
    const pass: TMatchAction = { type: 'pass' };
    const second = expectOk(applyAction(state, terrain, pass)).state;
    const third = expectOk(applyAction(second, terrain, pass)).state;
    expect(chargeOf(third)).toBe(10);
    third.wind = 0;
    const flat: TMatchAction = { ...SHOT, angle: 0, power: 1 };
    // 165 damage.
    expect(chargeOf(expectOk(applyAction(leanFor(third, 0), terrain, flat)).state)).toBe(28);
    const away: TMatchAction = { ...SHOT, angle: 90, power: 0 };
    expect(chargeOf(expectOk(applyAction(leanFor(third, 90), terrain, away)).state)).toBe(20);
  });
});

it('gives the dragon only to those who leave their weapon to chance', () => {
  const draw = (weaponId: string, seed: number) =>
    createMatch({
      mode: 'item',
      mapId: 'test',
      seed,
      terrain: createTerrain(),
      spawns: [{ x: 300, y: 50, team: 0 }],
      players: createPlayers(1).map((player) => ({ ...player, weaponId })),
    }).characters[0]?.weaponId;
  expect(WEAPON_CHOICES).not.toContain('dragon');
  expect(draw('bee', 1)).toBe('bee');
  const drawn = Array.from({ length: 1300 }, (_, seed) => draw(RANDOM_WEAPON, seed));
  expect(new Set(drawn).size).toBe(WEAPONS.length);
  const dragons = drawn.filter((id) => id === 'dragon').length;
  expect(dragons).toBeGreaterThan(60);
  expect(dragons).toBeLessThan(140);
});

describe('what hits leave behind', () => {
  const pass: TMatchAction = { type: 'pass' };
  const flat: TMatchAction = { ...SHOT, angle: 0, power: 1 };
  /** p0 hits p1 with this weapon; both have it. */
  const hit = (weaponId: string, usedItems: string[] = []) => {
    const terrain = createTerrain();
    const state = leanFor(startMatch(terrain, 1, 2), 0);
    for (const character of state.characters) Object.assign(character, { weaponId, usedItems });
    return { terrain, ...expectOk(applyAction(state, terrain, flat)) };
  };
  const of = (state: TMatchState, id: string) => {
    const character = state.characters.find((c) => c.id === id);
    if (!character) throw new Error(`No ${id}`);
    return character;
  };
  const lossOf = (events: TMatchEvent[]) =>
    events.flatMap((event) => (event.type === 'damage' && event.id === 'p1' ? [event.amount] : []));

  it('poisons with the doll whenever the turn of its victim begins, but leaves 200 health', () => {
    const { terrain, state, events } = hit('budu');
    expect(lossOf(events)).toEqual([125, 20]);
    of(state, 'p1').health = 230;
    const losses: number[][] = [];
    let current = state;
    for (let turn = 0; turn < 28; turn++) {
      const result = expectOk(applyAction(current, terrain, pass));
      losses.push(lossOf(result.events));
      current = result.state;
    }
    // Every other turn is the one of the shooter.
    expect(losses.slice(0, 6)).toEqual([[], [20], [], [10], [], []]);
    expect(of(current, 'p1')).toMatchObject({ health: 200, statuses: {} });
  });

  it('poisons more with every shot, but once for all of its missiles', () => {
    const { state } = hit('budu');
    const again = (from: TMatchState, usedItems: string[]) => {
      const characters = from.characters.map((c) => ({
        ...c,
        // Out of the hole of the last one.
        y: GROUND,
        health: 1000,
        usedItems: c.id === 'p0' ? usedItems : [],
      }));
      const next = leanFor({ ...from, characters, activeId: 'p0' }, 0);
      return expectOk(applyAction(next, createTerrain(), flat)).state;
    };
    expect(of(state, 'p1').poisonStacks).toBe(1);
    const second = again(state, ['triple']);
    expect(of(second, 'p1').poisonStacks).toBe(2);
    let last = second;
    for (let count = 0; count < 5; count++) last = again(last, []);
    expect(of(last, 'p1').poisonStacks).toBe(5);
  });

  it('slows with the fish for two turns, and moves attack and defense to the shooter', () => {
    const { terrain, state } = hit('fish');
    expect(of(state, 'p1')).toMatchObject({ stamina: 88, statuses: { freeze: 2 } });
    expect(of(state, 'p0').statuses).toEqual({ boost: 1 });
    const attack = (id: string) => getAttackShare(of(state, id));
    const exposed = (id: string) => getExposedShare(of(state, id));
    expect([attack('p0'), attack('p1')]).toEqual([1.15, 0.85]);
    expect([exposed('p0'), exposed('p1')]).toEqual([0.85, 1.15]);

    let current = state;
    for (let turn = 0; turn < 3; turn++) {
      current = expectOk(applyAction(current, terrain, pass)).state;
    }
    expect(of(current, 'p1').statuses).toEqual({});
    expect(of(current, 'p0').statuses).toEqual({});
  });

  it('stops whoever a special fish hits for a turn', () => {
    const terrain = createTerrain();
    const state = startMatch(terrain, 1, 2);
    for (const character of state.characters) {
      Object.assign(character, { weaponId: 'fish', charge: 100 });
    }
    const armed = expectOk(applyAction(state, terrain, { type: 'special' })).state;
    const shot = expectOk(applyAction(leanFor(armed, 0), terrain, flat));
    expect(of(shot.state, 'p1')).toMatchObject({ stamina: 0, statuses: { root: 1 } });
    const walk: TMatchAction = { type: 'move', direction: 1, distance: 5 };
    expect(applyAction(shot.state, terrain, walk).ok).toBe(false);
    const next = expectOk(applyAction(shot.state, terrain, pass)).state;
    expect(of(next, 'p1').statuses).toEqual({});
  });

  it('makes the dizzy hurt less, and hammers hurt them more', () => {
    const { state } = hit('hammer');
    expect(getAttackShare(of(state, 'p1'))).toBe(0.9);
    expect(getBonusShare(of(state, 'p0'), of(state, 'p1'))).toBe(1.4);
    expect(getBonusShare(of(state, 'p1'), of(state, 'p0'))).toBe(1);
  });

  it('is nothing after a nuke or with other weapons', () => {
    expect(of(hit('budu', ['nuclear']).state, 'p1').statuses).toEqual({});
    expect(of(hit('cannon').state, 'p1').statuses).toEqual({});
  });

  it('makes flying daggers hurt more once their owner is low on health', () => {
    const owner = of(hit('flyingdagger').state, 'p0');
    expect(getAttackShare({ ...owner, health: 301 })).toBe(1);
    expect(getAttackShare({ ...owner, health: 300 })).toBe(1.4);
  });

  it('wears off scarecrows with every turn', () => {
    const { terrain, state } = hit('cannon');
    const statuses = { poison: 2, freeze: 2 };
    Object.assign(of(state, 'p0'), { monsterId: 'monster_scarecrow_01', statuses });
    const before = of(state, 'p0').health;
    const next = expectOk(applyAction(state, terrain, pass)).state;
    expect(before - of(next, 'p0').health).toBe(20);
    expect(of(next, 'p0').statuses).toEqual({ poison: 1, freeze: 1 });
  });
});

describe('time in the air', () => {
  /** On p0, who fires straight up with this power. */
  const hurt = (weaponId: string, power: number) => {
    const terrain = createTerrain();
    const state = leanFor(startMatch(terrain, 1, 2), 90);
    for (const character of state.characters) character.weaponId = weaponId;
    const { events } = expectOk(applyAction(state, terrain, { ...SHOT, angle: 90, power }));
    const damage = events.find(({ type }) => type === 'damage');
    return damage?.type === 'damage' ? damage.amount : 0;
  };

  it('strengthens the bee and weakens thunder', () => {
    // 0.5, 1.5 and 3.5 seconds.
    expect([0.1, 0.3, 0.7].map((power) => hurt('bee', power))).toEqual(
      [1, 1.25, 1.75].map((share) => Math.round(121 * 0.96 * share)),
    );
    // 0.5 and 2 seconds: a third of the way to its weakest, and past it. Its owner takes only a
    // part of its own hits.
    expect([0.1, 0.4].map((power) => hurt('thunder', power))).toEqual(
      [0.86, 0.6].map((share) => Math.round(219 * 0.94 * 0.3 * share)),
    );
  });
});

it('counts a shot that hurts nobody as a miss', () => {
  const terrain = createTerrain();
  const state = leanFor(startMatch(terrain, 1, 1), 90);
  const { characters } = expectOk(
    applyAction(state, terrain, { ...SHOT, angle: 90, power: 0.1 }),
  ).state;
  expect(characters.find(({ id }) => id === state.activeId)?.score).toMatchObject({
    shots: 1,
    hits: 0,
  });
});

it('keeps the score of kills, damage and assists', () => {
  const terrain = createTerrain();
  const state = leanFor(startMatch(terrain, 1, 1, 2), 90);
  const [shooter, helper, target] = state.characters;
  if (!shooter || !helper || !target) throw new Error('No characters');
  Object.assign(target, { x: shooter.x, y: shooter.y, health: 10, hurtBy: [helper.id] });
  state.activeId = shooter.id;
  const next = expectOk(applyAction(state, terrain, { ...SHOT, angle: 90, power: 0.1 })).state;
  const scoreOf = (id: string) => next.characters.find((c) => c.id === id)?.score;
  // Hurting oneself does not count.
  expect(scoreOf(shooter.id)).toEqual({ kills: 1, damage: 10, assists: 0, shots: 1, hits: 1 });
  expect(scoreOf(helper.id)).toEqual({ kills: 0, damage: 0, assists: 1, shots: 0, hits: 0 });
});
