import { describe, expect, it } from 'vitest';

import {
  applyAction,
  applyGhostAction,
  chooseGhostActions,
  removePlayer,
  type TMatchState,
} from '../src';

import { createTerrain, expectOk, startMatch } from './helpers';

/** Without anything that adds to it. */
const GHOST_ENERGY = 450;

const terrain = createTerrain();
const PASS = { type: 'pass' } as const;

/** p0 and p2 of team 1 against p1; p0 has the turn and p2 is a ghost. */
const startWithGhost = (changes: Partial<TMatchState> = {}): TMatchState => {
  const state = startMatch(terrain, 1, 2, 1);
  const characters = state.characters.map((c) =>
    c.id === 'p2' ? { ...c, health: 0, ghost: { x: 800, y: 300, energy: GHOST_ENERGY } } : c,
  );
  return { ...state, mode: 'item', characters, ...changes };
};
const ghostOf = (state: TMatchState, id = 'p2') => state.characters.find((c) => c.id === id);
const pass = (state: TMatchState) => expectOk(applyAction(state, terrain, PASS));
const send = (state: TMatchState, x: number, y: number) =>
  expectOk(applyGhostAction(state, terrain, 'p2', { type: 'haunt', x, y })).state;

it('makes a ghost of who dies, where it stood', () => {
  const state = startMatch(terrain, 1, 2, 2);
  const characters = state.characters.map((c) => (c.id === 'p1' ? { ...c, health: 1 } : c));
  let after = { ...state, characters };
  for (let power = 0.15; power < 0.3 && !ghostOf(after, 'p1')?.ghost; power += 0.005) {
    const shot = { type: 'shoot', facing: 1, angle: 45, power } as const;
    after = expectOk(applyAction({ ...state, characters }, createTerrain(), shot)).state;
  }
  expect(ghostOf(after, 'p1')).toMatchObject({ health: 0, ghost: { x: 600 } });
  expect(ghostOf(after, 'p2')?.ghost).toBeUndefined();
});

describe('a ghost', () => {
  it('flies on at the start of each turn until it is there', () => {
    const sent = send(startWithGhost(), 200, 300);
    expect(ghostOf(sent)?.ghost).toMatchObject({ x: 800, target: { x: 200, y: 300 } });
    const first = pass(sent);
    expect(first.events.filter(({ type }) => type === 'haunt')).toHaveLength(1);
    const { x = 0 } = ghostOf(first.state)?.ghost ?? {};
    expect(x).toBeGreaterThan(200);
    expect(x).toBeLessThan(800);
    const second = pass(first.state);
    expect(ghostOf(second.state)?.ghost).toMatchObject({ x: 200, y: 300 });
    expect(ghostOf(second.state)?.ghost?.target).toBeUndefined();
    expect(pass(second.state).events.some(({ type }) => type === 'haunt')).toBe(false);
  });

  it('gets half of its strength to fly back each turn', () => {
    const fly = (state: TMatchState) => pass(state).state;
    const read = (state: TMatchState) => {
      const { x = 0, energy = 0 } = ghostOf(state)?.ghost ?? {};
      return [800 - x, energy];
    };
    const first = fly(send(startWithGhost(), 0, 300));
    expect(read(first)).toEqual([GHOST_ENERGY, GHOST_ENERGY / 2]);
    const second = fly(first);
    expect(read(second)).toEqual([GHOST_ENERGY * 1.5, GHOST_ENERGY / 2]);
    const resting = send(second, 125, 300);
    expect(read(fly(resting))[1]).toBe(GHOST_ENERGY);
    expect(read(fly(fly(resting)))[1]).toBe(GHOST_ENERGY);
  });

  it('catches only the boxes on its way', () => {
    const boxes = [
      { id: 1, x: 700, y: 320 },
      { id: 2, x: 700, y: 200 },
    ];
    const { state, events } = pass(send(startWithGhost({ boxes }), 600, 300));
    expect(state.boxes.map(({ id }) => id)).not.toContain(1);
    expect(state.boxes.map(({ id }) => id)).toContain(2);
    expect(events.filter(({ type }) => type === 'catch')).toMatchObject([{ boxId: 1, id: 'p2' }]);
    expect(ghostOf(state)?.items.filter(Boolean)).toHaveLength(1);
  });

  it('fills the gauge of its team in the mode without items', () => {
    const boxes = [{ id: 1, x: 700, y: 300 }];
    const { state } = pass(send(startWithGhost({ boxes, mode: 'notem' }), 600, 300));
    expect(state.gauges[1]).toBeGreaterThan(0);
    expect(state.gauges[2]).toBe(0);
    expect(ghostOf(state)?.items.filter(Boolean)).toHaveLength(0);
  });

  it('gives an item only to the teammate whose turn it is', () => {
    const before = startWithGhost();
    const characters = before.characters.map((c) =>
      c.id === 'p2' ? { ...c, items: ['plus1'] } : c,
    );
    const state = { ...before, characters };
    const use = { type: 'use', slot: 0 } as const;
    const { state: given, events } = expectOk(applyGhostAction(state, terrain, 'p2', use));
    expect(events).toEqual([{ type: 'use', at: 0, id: 'p0', itemId: 'plus1' }]);
    expect(ghostOf(given, 'p0')?.usedItems).toEqual(['plus1']);
    expect(ghostOf(given)?.items).toEqual([null]);
    expect(applyGhostAction(given, terrain, 'p2', use).ok).toBe(false);
    expect(applyGhostAction({ ...state, activeId: 'p1' }, terrain, 'p2', use).ok).toBe(false);
  });

  it('cannot do what the living do, nor leave the map', () => {
    const state = startWithGhost();
    expect(applyGhostAction(state, terrain, 'p2', PASS).ok).toBe(false);
    for (const [x, y] of [
      [-1, 10],
      [NaN, 10],
      [10, Infinity],
      [terrain.width + 1, 10],
    ] as const) {
      expect(applyGhostAction(state, terrain, 'p2', { type: 'haunt', x, y }).ok).toBe(false);
    }
    expect(applyGhostAction(state, terrain, 'p0', { type: 'haunt', x: 1, y: 1 }).ok).toBe(false);
  });

  it('is gone once its player leaves', () => {
    const { state } = expectOk(removePlayer(startWithGhost(), terrain, 'p2'));
    expect(ghostOf(state)?.ghost).toBeNull();
    expect(state.activeId).toBe('p0');
    expect(ghostOf(pass(state).state)?.ghost).toBeNull();
    expect(removePlayer(state, terrain, 'p2').ok).toBe(false);
  });
});

it('of a bot goes for the nearest box and helps its team', () => {
  const boxes = [
    { id: 1, x: 100, y: 300 },
    { id: 2, x: 700, y: 300 },
  ];
  const before = startWithGhost({ boxes });
  const characters = before.characters.map((c) =>
    c.id === 'p2' ? { ...c, items: ['damage05', 'nuclear'] } : c,
  );
  expect(chooseGhostActions({ ...before, characters }, 'p2')).toEqual([
    { type: 'use', slot: 1 },
    { type: 'haunt', x: 700, y: 300 },
  ]);
  expect(chooseGhostActions({ ...before, characters, activeId: 'p1' }, 'p2')).toHaveLength(1);
  expect(chooseGhostActions(before, 'p0')).toEqual([]);
  // Not when its teammate can kill without.
  const dying = characters.map((c) => (c.id === 'p1' ? { ...c, health: 20 } : c));
  expect(chooseGhostActions({ ...before, characters: dying }, 'p2')).toEqual([
    { type: 'haunt', x: 700, y: 300 },
  ]);
});

it('of a bot waits on the way of the next shot, where no other ghost goes', () => {
  const state = startWithGhost();
  const p2 = ghostOf(state);
  if (!p2) throw new Error('No ghost');
  const characters = [...state.characters, { ...p2, id: 'p3' }];
  const path = [600, 700, 800, 900, 1000].map((x) => ({ x, y: 150 }));
  let current: TMatchState = { ...state, characters };
  const targets = ['p2', 'p3'].map((id) => {
    const [action] = chooseGhostActions(current, id, path);
    if (action?.type !== 'haunt') throw new Error('It stays');
    current = expectOk(applyGhostAction(current, terrain, id, action)).state;
    return action.x;
  });
  expect(path.map(({ x }) => x)).toEqual(expect.arrayContaining(targets));
  expect(new Set(targets).size).toBe(2);
  // A box that is there already is better than one that may come.
  const boxes = [{ id: 1, x: 900, y: 400 }];
  expect(chooseGhostActions({ ...state, characters, boxes }, 'p2', path)).toEqual([
    { type: 'haunt', x: 900, y: 400 },
  ]);
});

describe('a captain', () => {
  /** p0 is the captain of p2, who lives. */
  const startWithCaptain = (): TMatchState => {
    const state = startMatch(terrain, 1, 2, 1);
    const characters = state.characters.map((c) => ({
      ...c,
      items: ['plus1'],
      isCaptain: c.id === 'p0' ? true : undefined,
    }));
    return { ...state, mode: 'captain', characters };
  };
  const use = { type: 'use', slot: 0 } as const;

  it('gets items from the living of its team', () => {
    const state = startWithCaptain();
    const { state: given } = expectOk(applyGhostAction(state, terrain, 'p2', use));
    expect(ghostOf(given, 'p0')?.usedItems).toEqual(['plus1']);
    expect(ghostOf(given)?.items).toEqual([null]);
    expect(applyGhostAction(state, terrain, 'p1', use).ok).toBe(false);
    expect(applyGhostAction({ ...state, activeId: 'p2' }, terrain, 'p0', use).ok).toBe(false);
    expect(chooseGhostActions(state, 'p2')).toEqual([use]);
    expect(chooseGhostActions(state, 'p1')).toEqual([]);
  });

  it('fires everything twice', () => {
    const state = startWithCaptain();
    const shoot = { type: 'shoot', facing: 1, angle: 45, power: 0.3 } as const;
    const count = (characters: TMatchState['characters']) =>
      expectOk(applyAction({ ...state, characters }, createTerrain(), shoot)).events.filter(
        ({ type }) => type === 'missile',
      ).length;
    const others = state.characters.map((c) => ({ ...c, isCaptain: undefined }));
    expect(count(state.characters)).toBe(2 * count(others));
  });

  it('may die or leave without ending the match', () => {
    const { state } = expectOk(removePlayer(startWithCaptain(), terrain, 'p0'));
    expect(state.winner).toBeFalsy();
    expect(state.activeId).toBe('p1');
  });
});

it('lets anyone waiting throw an item away', () => {
  const before = startMatch(terrain, 1, 2);
  const state = {
    ...before,
    characters: before.characters.map((c) => ({ ...c, items: ['plus1'] })),
  };
  const drop = { type: 'drop', slot: 0 } as const;
  const { state: after } = expectOk(applyGhostAction(state, terrain, 'p1', drop));
  expect(ghostOf(after, 'p1')?.items).toEqual([null]);
});
