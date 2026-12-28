import { describe, expect, it } from 'vitest';

import { createMatch, drawCard, type TMode } from '../src';

import { createPlayers, createTerrain } from './helpers';

const terrain = createTerrain();

describe('the captains', () => {
  const draw = (seed: number, mode: TMode, volunteers?: string[]) =>
    createMatch({
      mode,
      mapId: 'test',
      seed,
      terrain,
      spawns: [0, 1, 2, 3].map((index) => ({ x: 400 + index * 200, y: 100, team: 0 })),
      players: createPlayers(1, 2, 1, 2),
      volunteers,
    })
      .characters.filter(({ isCaptain }) => isCaptain)
      .map(({ id }) => id)
      .sort();
  const seeds = Array.from({ length: 40 }, (_, seed) => seed);

  it('are one of each team, any of them', () => {
    const drawn = seeds.map((seed) => draw(seed, 'cap-notem').join());
    expect(new Set(drawn)).toEqual(new Set(['p0,p1', 'p0,p3', 'p1,p2', 'p2,p3']));
    expect(draw(1, 'item', ['p0'])).toEqual([]);
  });

  it('are those who asked, if anyone did', () => {
    const drawn = seeds.map((seed) => draw(seed, 'captain', ['p2', 'stranger']));
    expect(drawn.every((ids) => ids.includes('p2') && ids.length === 2)).toBe(true);
    expect(new Set(drawn.map((ids) => ids.join())).size).toBe(2);
  });
});

describe('a result card', () => {
  const draw = (...numbers: number[]) =>
    drawCard({ exp: 100, gold: 400 }, () => numbers.shift() ?? 0);

  it('has one of the values of gold, or half as often a share of the experience', () => {
    expect(draw(0, 0)).toEqual({ exp: 0, gold: 10 });
    expect(draw(0.66, 0.999)).toEqual({ exp: 0, gold: 1000 });
    expect(draw(0.67, 0)).toEqual({ exp: 40, gold: 0 });
    expect(draw(0.999, 0.999)).toEqual({ exp: 120, gold: 0 });
  });

  it('is never worth nothing', () => {
    expect(drawCard({ exp: 0, gold: 0 }, () => 0)).toEqual({ exp: 0, gold: 10 });
    expect(drawCard({ exp: 0, gold: 0 }, () => 0.9)).toEqual({ exp: 20, gold: 0 });
  });
});
