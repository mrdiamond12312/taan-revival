import { describe, expect, it } from 'vitest';

import {
  ABILITY,
  applyAction,
  chooseBotAction,
  chooseBotTurn,
  rememberShot,
  type TBotShot,
  TERRAIN,
  type TMatchState,
  WEAPONS,
} from '../src';

import { createTerrain, expectOk, GROUND, hasSameCells, startMatch } from './helpers';

/** Aims without any error. */
const steady = () => 0.5;

describe('chooseBotAction', () => {
  const start = (change: Partial<TMatchState['characters'][number]> = {}) => {
    const terrain = createTerrain(3000);
    const state = startMatch(terrain, 1, 2);
    state.characters = state.characters.map((c) => ({ ...c, items: [], ...change }));
    return { terrain, state };
  };
  const damaged = (state: TMatchState, botId: string) =>
    state.characters.filter(({ id, health, maxHealth }) => id !== botId && health < maxHealth);

  it.each(WEAPONS.map(({ id }) => id))('hits an enemy with the %s', (weaponId) => {
    const { terrain, state } = start({ weaponId });
    let current = state;
    const botId = state.activeId;
    for (let action = 0; action < 20 && current.turn === state.turn; action++) {
      current = expectOk(
        applyAction(current, terrain, chooseBotAction(current, terrain, 'normal', steady)),
      ).state;
    }
    expect(current.turn).toBe(state.turn + 1);
    expect(damaged(current, botId)).toHaveLength(1);
    expect(current.characters.find(({ id }) => id === botId)?.health).toBe(1000);
  });

  it('climbs to the flat top of a cliff when it leans too far back below it', () => {
    const { terrain, state } = start({ weaponId: 'boomerang' });
    // Up to the right, flat for a few pixels, and then a drop.
    const top = { from: 610, to: 624, y: GROUND - 100 };
    for (let x = 400; x < top.to; x++) {
      const y = top.y + Math.round(Math.max(0, top.from - x) * 0.4);
      for (let row = y; row < GROUND; row++) {
        terrain.cells[row * terrain.width + x] = TERRAIN.DESTRUCTIBLE;
      }
    }
    let current: TMatchState = {
      ...state,
      wind: -5,
      characters: state.characters.map((c) =>
        c.id === 'p0' ? { ...c, x: 602, y: top.y + 3, slope: 20 } : { ...c, x: 2140, facing: -1 },
      ),
    };
    const actions = chooseBotTurn(current, terrain, 'nightmare', steady);
    for (const action of actions) current = expectOk(applyAction(current, terrain, action)).state;
    expect(actions[0]).toMatchObject({ type: 'move', direction: 1 });
    expect(damaged(current, 'p0')).toHaveLength(1);
  }, 30_000);

  it.each(['normal', 'hard', 'nightmare'] as const)(
    'lands a fan of three on one spot over its back when %s',
    (level) => {
      const { terrain, state } = start({ weaponId: 'budu' });
      const characters = state.characters.map((c) =>
        c.id === state.activeId
          ? { ...c, x: 2200, slope: 58, stamina: 0, usedItems: ['triple_spread'] }
          : { ...c, x: 1300 },
      );
      const from = { ...state, wind: 0, characters };
      const action = chooseBotAction(from, terrain, level, steady);
      const after = expectOk(applyAction(from, terrain, action)).state;
      expect(action).toMatchObject({ type: 'shoot', facing: 1 });
      // One of them does 130 at most.
      expect(after.characters.find(({ id }) => id !== state.activeId)?.health).toBeLessThan(700);
    },
    15_000,
  );

  it.each(['hard', 'nightmare'] as const)(
    'walks off a steep slope to land a fan of three better, but not onto one, when %s',
    (level) => {
      /** A hill of 45 degrees to each side, from 1530 to 1690. */
      const walksFrom = (x: number, y: number, slope: number) => {
        const { terrain, state } = start({ weaponId: 'gun' });
        for (let step = 0; step < 160; step++) {
          for (let row = GROUND - Math.min(step, 160 - step); row < GROUND; row++) {
            terrain.cells[row * terrain.width + 1530 + step] = TERRAIN.DESTRUCTIBLE;
          }
        }
        const characters = state.characters.map((c) =>
          c.id === state.activeId
            ? { ...c, x, y, slope, usedItems: ['triple_spread'] }
            : { ...c, x: 2500 },
        );
        const from = { ...state, wind: 0, boxes: [], characters };
        return chooseBotTurn(from, terrain, level, steady).some(({ type }) => type === 'move');
      };
      expect(walksFrom(1570, GROUND - 40, 45)).toBe(true);
      expect(walksFrom(1500, GROUND, 0)).toBe(false);
    },
    30_000,
  );

  it('steps aside on a peg to come down steeply on whoever falls to the next one', () => {
    const { terrain, state } = start({ weaponId: 'gun', items: ['plus2'] });
    terrain.cells.fill(TERRAIN.AIR);
    const tops = [GROUND - 200, GROUND, GROUND + 150];
    // Like those of `oing`: flat for four pixels, and lower to each side.
    for (const middle of [600, 900]) {
      for (const top of tops) {
        for (const [row, half] of [2, 3, 4, 4].entries()) {
          const from = (top + row) * terrain.width + middle;
          terrain.cells.fill(TERRAIN.DESTRUCTIBLE, from - half, from + half);
        }
      }
    }
    const y = tops[0] ?? 0;
    let current: TMatchState = {
      ...state,
      wind: 0,
      characters: state.characters.map((c) =>
        c.id === state.activeId ? { ...c, x: 600, y } : { ...c, x: 900, y, facing: -1 },
      ),
    };
    const actions = chooseBotTurn(current, terrain, 'nightmare', steady);
    for (const action of actions) current = expectOk(applyAction(current, terrain, action)).state;
    expect(actions.map(({ type }) => type)).toEqual(['use', 'move', 'shoot']);
    // It falls past the last one: three volleys, three pegs.
    expect(current.characters.find(({ id }) => id !== state.activeId)?.health).toBe(0);
  }, 30_000);

  describe('against someone below a roof of earth', () => {
    /** 70 pixels of it over the whole map, high above the enemy, with a gift on the way of a shot. */
    const begin = (change: Partial<TMatchState['characters'][number]>) => {
      const { terrain, state } = start({ weaponId: 'gun', ...change });
      const roof = GROUND - 350;
      for (let y = roof; y < roof + 70; y++) {
        terrain.cells.fill(TERRAIN.DESTRUCTIBLE, y * terrain.width, (y + 1) * terrain.width);
      }
      state.characters = state.characters.map((c) =>
        c.id === state.activeId ? { ...c, x: 500, y: roof } : { ...c, x: 1500, facing: -1 },
      );
      state.boxes = [{ id: 1, x: 900, y: roof - 250 }];
      return { terrain, state };
    };

    it.each(['normal', 'hard', 'nightmare'] as const)(
      'fires a special shot through it when %s',
      (level) => {
        const { terrain, state } = begin({ charge: 100 });
        let current = state;
        const actions = chooseBotTurn(state, terrain, level, steady);
        for (const action of actions) {
          current = expectOk(applyAction(current, terrain, action)).state;
        }
        expect(actions.map(({ type }) => type)).toContain('special');
        expect(damaged(current, state.activeId)).toHaveLength(1);
      },
      30_000,
    );

    it.each(['normal', 'hard', 'nightmare'] as const)(
      'opens the way with plain shots, in a few turns, when %s',
      (level) => {
        const { terrain, state } = begin({});
        let current = state;
        let turns = 0;
        while (damaged(current, state.activeId).length === 0 && turns < 6) {
          turns++;
          for (const action of chooseBotTurn(current, terrain, level, steady)) {
            current = expectOk(applyAction(current, terrain, action)).state;
          }
          if (current.winner) break;
          current = expectOk(applyAction(current, terrain, { type: 'pass' })).state;
          // Nothing but the way it opens gets it there.
          current.characters = current.characters.map((c) => ({ ...c, items: [], charge: 0 }));
        }
        expect(turns).toBeLessThan(5);
      },
      60_000,
    );
  });

  it.each(['cannon', 'gun', 'gravitydagger'])(
    'digs its way out of a pit with the %s',
    (weaponId) => {
      const { terrain, state } = start({ weaponId });
      const depth = 120;
      for (let y = GROUND; y < GROUND + depth; y++) {
        terrain.cells.fill(TERRAIN.AIR, y * terrain.width + 570, y * terrain.width + 631);
      }
      let current: TMatchState = {
        ...state,
        characters: state.characters.map((c) =>
          c.id === 'p0' ? { ...c, x: 600, y: GROUND + depth } : { ...c, x: 1300, facing: -1 },
        ),
      };
      let turns = 0;
      while (damaged(current, 'p0').length === 0 && turns < 8) {
        turns++;
        const { turn } = current;
        for (let action = 0; action < 9 && current.turn === turn; action++) {
          const next = chooseBotAction(current, terrain, 'normal', steady);
          current = expectOk(applyAction(current, terrain, next)).state;
        }
        // The other one waits.
        current = expectOk(applyAction(current, terrain, { type: 'pass' })).state;
      }
      expect(turns).toBeLessThan(7);
    },
  );

  it.each(['hard', 'nightmare'] as const)('steps away from a teammate when it is %s', (level) => {
    const terrain = createTerrain(3000);
    const state = startMatch(terrain, 1, 1, 2);
    // Behind it: past one in its way it would walk only to shoot.
    const places = [640, 600, 1500];
    state.characters = state.characters.map((c) => ({
      ...c,
      items: [],
      x: places[Number(c.id.slice(1))] ?? 0,
    }));
    const walks = chooseBotTurn(state, terrain, level, steady).filter((a) => a.type === 'move');
    const after = walks.reduce(
      (before, walk) => expectOk(applyAction(before, terrain, walk)).state,
      state,
    );
    const [bot, mate] = after.characters;
    expect(Math.abs((bot?.x ?? 0) - (mate?.x ?? 0))).toBeGreaterThan(80);
  });

  it.each(['normal', 'hard'] as const)('hits whom it can hurt more when it is %s', (level) => {
    const terrain = createTerrain(3000);
    const state = startMatch(terrain, 1, 2, 2);
    const places = [1500, 1000, 2000];
    for (const guarded of ['p1', 'p2']) {
      state.characters = state.characters.map((c) => ({
        ...c,
        items: [],
        x: places[Number(c.id.slice(1))] ?? 0,
        abilities: c.id === guarded ? [{ type: ABILITY.defense, value: 0.8 }] : [],
      }));
      const action = chooseBotAction(state, terrain, level, steady);
      expect(action).toMatchObject({ type: 'shoot', facing: guarded === 'p1' ? 1 : -1 });
    }
  });

  it('uses an item before it shoots, but only one', () => {
    const { terrain, state } = start({ items: ['double', 'power'] });
    const first = chooseBotAction(state, terrain, 'normal', steady);
    expect(first.type).toBe('use');
    const next = expectOk(applyAction(state, terrain, first)).state;
    expect(chooseBotAction(next, terrain, 'normal', steady).type).not.toBe('use');
  });

  it('keeps POWER for a turn without a special shot, and uses nothing after that', () => {
    const { terrain, state } = start({ items: ['power', 'damage50'], charge: 100 });
    let current = state;
    const used: string[] = [];
    for (let action = 0; action < 9; action++) {
      const next = chooseBotAction(current, terrain, 'hard', steady);
      if (next.type === 'shoot') break;
      if (next.type !== 'move') used.push(next.type === 'use' ? `use ${next.slot}` : next.type);
      current = expectOk(applyAction(current, terrain, next)).state;
    }
    expect(used).toEqual(['use 1', 'special']);
  });

  it('changes neither the state nor the terrain, and never fires what the rules refuse', () => {
    const { terrain, state } = start({ charge: 100 });
    const before = JSON.stringify(state);
    const cells = Uint8Array.from(terrain.cells);
    for (let seed = 0; seed < 10; seed++) {
      const action = chooseBotAction(state, terrain, 'hard', () => seed / 10);
      expect(JSON.stringify(state)).toBe(before);
      expect(hasSameCells(terrain, { ...terrain, cells })).toBe(true);
      const copy = { ...terrain, cells: Uint8Array.from(cells) };
      expectOk(applyAction(state, copy, action));
    }
  });

  it('does more damage the better it is', () => {
    let seed = 7;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const [easy = 0, normal = 0, hard = 0] = (['easy', 'normal', 'hard'] as const).map((level) => {
      let total = 0;
      for (const { id: weaponId } of WEAPONS) {
        const { terrain, state } = start({ weaponId });
        // Far enough that a small mistake misses.
        state.characters = state.characters.map((c) =>
          c.id === state.activeId ? c : { ...c, x: 1500 },
        );
        for (let round = 0; round < 2; round++) {
          const copy = { ...terrain, cells: Uint8Array.from(terrain.cells) };
          let current = state;
          for (let action = 0; action < 9 && current.turn === state.turn; action++) {
            const next = chooseBotAction(current, copy, level, random);
            current = expectOk(applyAction(current, copy, next)).state;
          }
          for (const hit of damaged(current, state.activeId)) total += hit.maxHealth - hit.health;
        }
      }
      return total;
    });
    expect(normal).toBeGreaterThan(easy);
    expect(hard).toBeGreaterThan(normal);
    // More than usual: hard bots play their shots out, with every weapon.
  }, 60_000);

  it('thinks its whole turn through before the first item', () => {
    const { terrain, state } = start({ items: ['plus1', 'damage50'], charge: 100 });
    state.characters = state.characters.map((c) => ({ ...c, health: 1000, maxHealth: 1000 }));
    const plan = chooseBotTurn(state, terrain, 'nightmare', () => 0);
    expect(plan.map(({ type }) => type)).toEqual(['use', 'use', 'special', 'shoot']);
    let current: TMatchState = state;
    for (const action of plan) current = expectOk(applyAction(current, terrain, action)).state;
    expect(current.turn).toBe(state.turn + 1);
    expect(damaged(current, state.activeId)).toHaveLength(1);
  });

  it.each(WEAPONS.map(({ id }) => id))(
    'never misses in a nightmare with the %s',
    (weaponId) => {
      let isDone = 0;
      for (const x of [900, 1700]) {
        for (const wind of [-3, 2]) {
          const { terrain, state } = start({ weaponId });
          state.wind = wind;
          state.characters = state.characters.map((c) =>
            c.id === state.activeId ? c : { ...c, x },
          );
          let current: TMatchState = state;
          for (let action = 0; action < 9 && current.turn === state.turn; action++) {
            const next = chooseBotAction(current, terrain, 'nightmare', () => 0.9);
            current = expectOk(applyAction(current, terrain, next)).state;
          }
          isDone += Number(damaged(current, state.activeId).length === 1);
        }
      }
      expect(isDone).toBe(4);
    },
    20_000,
  );

  describe('with a boomerang', () => {
    /** Fires until the turn is over, with a wall right next to the bot on the side of its enemy. */
    const fire = (level: 'normal' | 'hard' | 'nightmare', wind: number, wall: number) => {
      const { terrain, state } = start({ weaponId: 'boomerang', stamina: 0 });
      state.wind = wind;
      const side = Math.sign(wind);
      state.characters = state.characters.map((c) => ({
        ...c,
        x: c.id === state.activeId ? 1500 : 1500 + side * 600,
      }));
      for (let y = GROUND - wall; y < GROUND; y++) {
        const row = y * terrain.width + 1500 + side * 35;
        terrain.cells.fill(TERRAIN.SOLID, row - 5, row + 5);
      }
      let current = state;
      for (let action = 0; action < 9; action++) {
        const next = chooseBotAction(current, terrain, level, steady);
        const { state: after, events } = expectOk(applyAction(current, terrain, next));
        if (next.type === 'shoot') {
          const hits = events.flatMap((event) => (event.type === 'damage' ? [event] : []));
          return {
            isAway: next.facing !== side,
            hits: hits.map(({ id, isBonus }) => [id, isBonus]),
          };
        }
        current = after;
      }
      return undefined;
    };

    it.each(['normal', 'hard', 'nightmare'] as const)(
      'throws it away from an enemy behind a wall, for the wind to bring it back: %s',
      (level) => {
        for (const wind of [-3, 3]) {
          expect(fire(level, wind, 200)).toEqual({ isAway: true, hits: [['p1', true]] });
        }
      },
    );

    it('rather hits once it has turned, which hurts more', () => {
      for (const wind of [-4, -2, 2, 4]) {
        expect(fire('hard', wind, 0)?.hits).toEqual([['p1', true]]);
      }
    });
  });

  describe('in a nightmare, against a single enemy', () => {
    const fire = (weaponId: string, x: number, usedItems: string[], floor?: number) => {
      const terrain = createTerrain(3000, 600, floor);
      const state = startMatch(terrain, 1, 2);
      state.characters = state.characters.map((c) =>
        c.id === state.activeId ? { ...c, weaponId, usedItems } : { ...c, x, items: [] },
      );
      const action = chooseBotAction(state, terrain, 'nightmare', steady);
      const after = expectOk(applyAction(state, terrain, action)).state;
      const find = (from: TMatchState) => from.characters.find(({ id }) => id !== state.activeId);
      const [before, hit] = [find(state), find(after)];
      return {
        action,
        damage: (before?.health ?? 0) - (hit?.health ?? 0),
        dropped: (hit?.y ?? 0) - (before?.y ?? 0),
      };
    };

    it('lands every shot of a fan of three on it', () => {
      // Two do about 325 health: only the third gets past `VOLLEY_LIMIT`.
      expect(fire('cannon', 1000, ['triple_spread']).damage).toBeGreaterThan(430);
    });

    it('lets the bee fly for as long as it can', () => {
      const { action, damage } = fire('bee', 1300, []);
      // Of 35 to 65 degrees.
      expect(action.type === 'shoot' && action.angle).toBeGreaterThan(55);
      // More than the 133 of a short flight.
      expect(damage).toBeGreaterThan(170);
    });

    it('digs with the fan below where the ground can break all the way', () => {
      const { dropped } = fire('fan', 900, [], TERRAIN.DESTRUCTIBLE);
      expect(dropped).toBeGreaterThan(45);
    });
  });

  it.each(['normal', 'hard', 'nightmare'] as const)(
    'finds a place to fire over a wall when %s',
    (level) => {
      const { terrain, state } = start({ weaponId: 'cannon' });
      // Right in front of it, higher than its steepest shot from there.
      for (let y = GROUND - 110; y < GROUND; y++) {
        terrain.cells.fill(TERRAIN.SOLID, y * terrain.width + 440, y * terrain.width + 460);
      }
      state.characters = state.characters.map((c) =>
        c.id === state.activeId ? c : { ...c, x: 900 },
      );
      const from = Date.now();
      let current = state;
      let walks = 0;
      for (let action = 0; action < 20 && current.turn === state.turn; action++) {
        const next = chooseBotAction(current, terrain, level, steady);
        if (next.type === 'move') walks++;
        current = expectOk(applyAction(current, terrain, next)).state;
      }
      expect(walks).toBeGreaterThan(0);
      expect(damaged(current, state.activeId)).toHaveLength(1);
      // The server does nothing else in the meantime.
      expect(Date.now() - from).toBeLessThan(2000);
    },
  );

  it.each(['easy', 'normal'] as const)('gets closer from shot to shot when %s', (level) => {
    const { terrain, state } = start({ weaponId: 'cannon' });
    state.characters = state.characters.map((c) =>
      c.id === state.activeId ? c : { ...c, x: 1500 },
    );
    // Always as far off as it can be.
    const shoot = (from: TMatchState, last?: TBotShot) => {
      const action = chooseBotAction(from, terrain, level, () => 0.99, undefined, last);
      if (action.type !== 'shoot') throw new Error('No shot');
      const copy = { ...terrain, cells: Uint8Array.from(terrain.cells) };
      const { events } = expectOk(applyAction(from, copy, action));
      const hole = events.find((event) => event.type === 'explode');
      const miss = hole?.type === 'explode' ? Math.abs(hole.crater.x - 1500) : Infinity;
      return { miss, last: rememberShot(from, action, last) };
    };
    const first = shoot(state);
    const second = shoot(state, first.last);
    const third = shoot(state, second.last);
    expect(second.miss).toBeLessThan(first.miss);
    expect(third.miss).toBeLessThan(first.miss * 0.6);
    // Another wind spoils some of it.
    expect(shoot({ ...state, wind: state.wind + 1 }, third.last).last.error).toBeGreaterThan(
      third.last.error,
    );
  });

  it('keeps its items and its special shot when the plain one kills', () => {
    const { terrain, state } = start({ items: ['triple', 'damage50'], charge: 100 });
    const against = (health: number) => {
      const characters = state.characters.map((c) =>
        c.id === state.activeId ? c : { ...c, health },
      );
      return chooseBotAction({ ...state, characters }, terrain, 'hard', steady).type;
    };
    expect(against(100)).toBe('shoot');
    expect(against(1000)).toBe('use');
  });

  it.each(['hard', 'nightmare'] as const)('makes room for a box when %s', (level) => {
    // Its plain shot kills, so that it uses none of them.
    const { terrain, state } = start({ items: ['triple', 'damage05', 'nuclear'] });
    state.characters = state.characters.map((c) =>
      c.id === state.activeId ? { ...c, stamina: 0 } : { ...c, health: 50 },
    );
    const boxes = [{ id: 1, x: 500, y: GROUND - 110 }];
    expect(chooseBotAction({ ...state, boxes }, terrain, level, steady)).toEqual({
      type: 'drop',
      slot: 1,
    });
    expect(chooseBotAction({ ...state, boxes: [] }, terrain, level, steady).type).toBe('shoot');
  });

  it('leaves a box for the teammate who plays next and has fewer items', () => {
    const terrain = createTerrain(3000);
    const state = startMatch(terrain, 1, 2, 1);
    const act = (mateItems: string[]) => {
      const characters = state.characters.map((c) => ({
        ...c,
        items: c.id === state.activeId ? ['nuclear', 'damage05', 'triple'] : mateItems,
      }));
      const boxes = [{ id: 1, x: 500, y: GROUND - 110 }];
      return chooseBotAction(
        { ...state, mode: 'item', characters, boxes },
        terrain,
        'hard',
        // It uses none itself.
        () => 1,
      );
    };
    expect(act(['nuclear', 'damage05', 'triple'])).toEqual({ type: 'drop', slot: 1 });
    expect(act([]).type).not.toBe('drop');
  });

  it('goes for whom its character likes, even in a nightmare', () => {
    const terrain = createTerrain(3000);
    const state = startMatch(terrain, 1, 2);
    const bot = state.characters.find(({ id }) => id === state.activeId);
    const enemy = state.characters.find(({ id }) => id !== state.activeId);
    if (!bot || !enemy) throw new Error('No bot');
    bot.weaponId = 'gun';
    state.characters = [
      bot,
      { ...enemy, id: 'near', x: bot.x + 400 },
      { ...enemy, id: 'weak', x: bot.x + 1300, health: 450 },
    ];
    const hits = (['brute', 'hunter'] as const).map((trait) => {
      const copy = { ...terrain, cells: Uint8Array.from(terrain.cells) };
      const action = chooseBotAction(state, terrain, 'nightmare', steady, trait);
      const { events } = expectOk(applyAction(state, copy, action));
      return events.flatMap((event) => (event.type === 'damage' ? [event.id] : []));
    });
    expect(hits).toEqual([['near'], ['weak']]);
  });

  it('picks on the healthiest when it is cocky', () => {
    const { terrain, state } = start({ weaponId: 'gun' });
    const enemy = state.characters.find(({ id }) => id !== state.activeId);
    if (!enemy) throw new Error('No enemy');
    state.characters = [
      ...state.characters.filter(({ id }) => id === state.activeId),
      { ...enemy, id: 'weak', x: 800, health: 450 },
      { ...enemy, id: 'healthy', x: 1700 },
    ];
    const action = chooseBotAction(state, terrain, 'normal', steady, 'cocky');
    const { events } = expectOk(applyAction(state, terrain, action));
    expect(events.flatMap((e) => (e.type === 'damage' ? [e.id] : []))).toEqual(['healthy']);
  });

  it.each(['normal', 'hard', 'nightmare'] as const)(
    'fires high when pissed and low when direct, and hits, when %s',
    (level) => {
      const { terrain, state } = start({ weaponId: 'cannon' });
      state.characters = state.characters.map((c) =>
        c.id === state.activeId ? c : { ...c, x: 1100 },
      );
      const fire = (trait: 'pissed' | 'direct') => {
        const from = { ...state, wind: -2 };
        const copy = { ...terrain, cells: Uint8Array.from(terrain.cells) };
        const action = chooseBotAction(from, terrain, level, steady, trait);
        if (action.type !== 'shoot') throw new Error('No shot');
        const { events } = expectOk(applyAction(from, copy, action));
        expect(events.some(({ type }) => type === 'damage')).toBe(true);
        return action.angle;
      };
      expect(fire('pissed')).toBeGreaterThan(fire('direct') + 15);
    },
  );

  it('knows what its weapon is good at, but not when it is easy', () => {
    const flight = (weaponId: string, level: 'easy' | 'hard') => {
      const { terrain, state } = start({ weaponId });
      state.characters = state.characters.map((c) =>
        c.id === state.activeId ? c : { ...c, x: 1500 },
      );
      const action = chooseBotAction(state, terrain, level, steady);
      const { events } = expectOk(applyAction(state, terrain, action));
      const missile = events.find(({ type }) => type === 'missile');
      return missile?.type === 'missile' ? missile.duration : 0;
    };
    expect(flight('bee', 'hard')).toBeGreaterThanOrEqual(2000);
    expect(flight('thunder', 'hard')).toBeLessThan(1500);
  });

  it('takes a box on the way to the enemy when it can', () => {
    const { terrain, state } = start();
    const caught = (level: 'easy' | 'hard') => {
      // Where a shot at the enemy 200 pixels away may pass.
      const boxes = [{ id: 1, x: 500, y: GROUND - 110 }];
      const copy = { ...terrain, cells: Uint8Array.from(terrain.cells) };
      const action = chooseBotAction({ ...state, boxes }, copy, level, steady);
      const result = expectOk(applyAction({ ...state, boxes }, copy, action));
      return result.events.some(({ type }) => type === 'catch');
    };
    expect(caught('hard')).toBe(true);
  });

  it('does not walk into a hole for a better shot', () => {
    const { terrain, state } = start();
    const bot = state.characters.find(({ id }) => id === state.activeId);
    if (!bot) throw new Error('No bot');
    // Nobody in reach, and a pit on the way.
    state.characters = state.characters.map((c) => (c.id === bot.id ? c : { ...c, x: 2900 }));
    for (let y = GROUND; y < GROUND + 120; y++) {
      terrain.cells.fill(0, y * terrain.width + bot.x + 20, y * terrain.width + bot.x + 140);
    }
    const action = chooseBotAction(state, terrain, 'hard', steady);
    expect(action).not.toMatchObject({ type: 'move', direction: 1 });
  });

  it('aims at another angle from turn to turn, and still hits', () => {
    const { terrain, state } = start();
    const angles = [1, 2, 3, 4, 5, 6].map((turn) => {
      const copy = { ...terrain, cells: Uint8Array.from(terrain.cells) };
      const action = chooseBotAction({ ...state, turn }, copy, 'hard', steady);
      const { events } = expectOk(applyAction({ ...state, turn }, copy, action));
      expect(events.some(({ type }) => type === 'damage')).toBe(true);
      return action.type === 'shoot' ? Math.round(action.angle) : 0;
    });
    expect(new Set(angles).size).toBeGreaterThan(2);
  });

  it('spreads poison: at whoever has none, with the item that fires most', () => {
    const terrain = createTerrain();
    const state = startMatch(terrain, 1, 2);
    const bot = state.characters.find(({ id }) => id === state.activeId);
    const enemy = state.characters.find(({ id }) => id !== state.activeId);
    if (!bot || !enemy) throw new Error('No bot');
    bot.weaponId = 'budu';
    const others = [0, 1, 2].map((index) => ({
      ...enemy,
      id: `enemy-${index}`,
      x: bot.x + (index === 0 ? 300 : 500 + index * 50),
      statuses: index === 0 ? { poison: 5 } : {},
    }));
    state.characters = [bot, ...others];
    const action = chooseBotAction(state, terrain, 'hard', steady);
    const { events } = expectOk(applyAction(state, terrain, action));
    const hit = events.flatMap((event) => (event.type === 'damage' ? [event.id] : []));
    expect(hit).toContain('enemy-1');

    bot.items = ['damage50', 'triple', 'nuclear'];
    expect(chooseBotAction(state, terrain, 'hard', steady)).toEqual({ type: 'use', slot: 1 });
  });

  it.each(['normal', 'hard', 'nightmare'] as const)(
    'leaves ground that one shot would break through when %s, and still fires',
    (level) => {
      const terrain = createTerrain(3000, 600, TERRAIN.DESTRUCTIBLE);
      const state = startMatch(terrain, 1, 2);
      state.characters = state.characters.map((c) => ({
        ...c,
        items: [],
        x: c.id === state.activeId ? 1000 : 1500,
      }));
      // 30 pixels of ground around the bot, with nothing under it.
      for (let y = GROUND + 30; y < terrain.height; y++) {
        terrain.cells.fill(TERRAIN.AIR, y * terrain.width + 900, y * terrain.width + 1080);
      }
      const actions = chooseBotTurn(state, terrain, level, steady);
      const after = actions
        .filter(({ type }) => type === 'move')
        .reduce((before, walk) => expectOk(applyAction(before, terrain, walk)).state, state);
      const x = after.characters.find(({ id }) => id === state.activeId)?.x ?? 0;
      expect(x < 900 || x >= 1080).toBe(true);
      expect(actions.at(-1)?.type).toBe('shoot');
    },
  );

  it.each([
    { level: 'nightmare', enemies: 1, items: ['plus2'], isLeaving: true },
    { level: 'nightmare', enemies: 1, items: [], isLeaving: false },
    { level: 'hard', enemies: 1, items: ['plus2'], isLeaving: false },
    { level: 'nightmare', enemies: 2, items: [], isLeaving: true },
  ] as const)(
    '$level against $enemies with $items leaves ground that holds two plain shots: $isLeaving',
    ({ level, enemies, items, isLeaving }) => {
      const terrain = createTerrain(3000, 600, TERRAIN.DESTRUCTIBLE);
      const teams = enemies === 1 ? ([1, 2] as const) : ([1, 2, 1, 2] as const);
      const state = startMatch(terrain, ...teams);
      state.mode = 'item';
      const places = [1000, 1500, 200, 1800];
      state.characters = state.characters.map((c) => ({
        ...c,
        items: c.team === 2 ? [...items] : [],
        x: places[Number(c.id.slice(1))] ?? 0,
      }));
      // Three plain shots of the cannon dig 120 deep.
      for (let y = GROUND + 100; y < terrain.height; y++) {
        terrain.cells.fill(TERRAIN.AIR, y * terrain.width + 900, y * terrain.width + 1080);
      }
      const isWalking = chooseBotTurn(state, terrain, level, steady).some(
        ({ type }) => type === 'move',
      );
      expect(isWalking).toBe(isLeaving);
    },
  );

  it.each(WEAPONS.map(({ id }) => id))(
    'still hits with the %s when its time runs out',
    (weaponId) => {
      const { terrain, state } = start({ weaponId, charge: 100, items: ['plus2', 'triple'] });
      // Each look at the clock costs some of it.
      let looks = 0;
      const getTimeSpent = () => looks++ / 40;
      const plan = chooseBotTurn(
        state,
        terrain,
        'nightmare',
        steady,
        undefined,
        undefined,
        getTimeSpent,
      );
      let current = state;
      for (const action of plan) current = expectOk(applyAction(current, terrain, action)).state;
      expect(damaged(current, state.activeId)).not.toHaveLength(0);
    },
  );

  it('drops an enemy off the map when that is quicker than its health', () => {
    const { AIR, DESTRUCTIBLE } = TERRAIN;
    // Ground of 40 pixels below everyone, with nothing under it.
    const terrain = createTerrain(3000, GROUND + 40, DESTRUCTIBLE);
    expect(terrain.cells).toContain(AIR);
    const state = startMatch(terrain, 1, 2);
    state.characters = state.characters.map((c) => ({ ...c, items: [], weaponId: 'cannon' }));
    const enemyId = state.characters.find(({ id }) => id !== state.activeId)?.id;
    let current = state;
    // Its health would take six hits.
    for (let action = 0; action < 20 && current.turn < state.turn + 5; action++) {
      const isBot = current.activeId !== enemyId;
      const next = isBot
        ? chooseBotAction(current, terrain, 'hard', steady)
        : ({ type: 'pass' } as const);
      current = expectOk(applyAction(current, terrain, next)).state;
      if (current.winner) break;
    }
    expect(current.characters.find(({ id }) => id === enemyId)?.health).toBe(0);
  });
});
