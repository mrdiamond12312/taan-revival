import type { TMapEmitter } from '@taan/game';
import { expect, it } from 'vitest';

import { getParticleLimit, listBirths, sampleParticles } from '@/game/sample-particles';
import { listFrames } from '@/game/sprite-frame';

const emitter: TMapEmitter = {
  interval: 100,
  count: 2,
  life: 250,
  extraLife: 0,
  area: { left: 0, right: 0, top: 0, bottom: 0 },
  velocity: [0, -100],
  gravity: [0, 0],
  angles: [0, 0],
  speedSpread: 0,
  fadeIn: 0,
  fadeOut: 100,
  start: 0,
  end: 0,
  randomFrames: 0,
};
const getAges = (time: number, change: Partial<TMapEmitter> = {}) =>
  sampleParticles({ ...emitter, ...change }, time).map((particle) => particle?.age);

it('keeps every particle at its own place in the list until it is gone', () => {
  expect(getParticleLimit(emitter)).toBe(6);
  expect(getAges(210)).toEqual([210, 210, 110, 110, 10, 10]);
  expect(getAges(260)).toEqual([undefined, undefined, 160, 160, 60, 60]);
  expect(getAges(310)).toEqual([10, 10, 210, 210, 110, 110]);
});

it('moves particles and fades them out', () => {
  const [particle] = sampleParticles(emitter, 200);
  expect(particle?.x).toBeCloseTo(0);
  expect(particle).toMatchObject({ y: -20, alpha: 0.5 });
});

it('lets some particles stay near and others fly up to twice as far', () => {
  const shards = { ...emitter, count: 60, speedSpread: 1 };
  const ways = sampleParticles(shards, 90).flatMap((particle) => (particle ? [-particle.y] : []));
  expect(Math.min(...ways)).toBeLessThan(2);
  expect(Math.max(...ways)).toBeGreaterThan(16);
  expect(Math.max(...ways)).toBeLessThanOrEqual(18);
});

it('emits only from its start to its end, over and over', () => {
  const window = { count: 1, life: 50, start: 200, end: 300 };
  expect(getAges(10, window)).toEqual([undefined]);
  expect(getAges(210, window)).toEqual([10]);
  expect(getAges(310, window)).toEqual([undefined]);
  expect(getAges(510, window)).toEqual([10]);
});

it('does not start over when it runs only once', () => {
  const window = { ...emitter, count: 1, life: 50, start: 0, end: 100 };
  expect(sampleParticles(window, 110)).toMatchObject([{ age: 10 }]);
  expect(sampleParticles(window, 110, true)).toEqual([undefined]);
});

it('gives each particle one of the pictures, and keeps it', () => {
  const debris = { ...emitter, life: 2000, randomFrames: 8 };
  const getFrames = (time: number) =>
    sampleParticles(debris, time, true).flatMap((particle) => particle?.frame ?? []);
  expect(new Set(getFrames(1900)).size).toBeGreaterThan(4);
  expect(getFrames(1900).every((frame) => frame >= 0 && frame < 8)).toBe(true);
  expect(getFrames(1000)).toEqual(getFrames(1090));
  expect(listFrames({ frameWidth: 0.25, frameHeight: 0.5 }, 8)[5]).toEqual({
    at: 0,
    x: 0.25,
    y: 0.5,
  });
});

it('throws a whole burst at once, with a place for every piece', () => {
  const shards = { ...emitter, count: 20, life: 2400, start: 200, end: 310 };
  expect(getParticleLimit(shards, true)).toBe(40);
  const alive = sampleParticles(shards, 1500, true).filter(Boolean);
  expect(alive).toHaveLength(40);
});

it('spreads what has one side only around the middle', () => {
  const glow = { ...emitter, count: 200, area: { left: 30, right: 0, top: 0, bottom: 0 } };
  const places = sampleParticles(glow, 90).flatMap((particle) => (particle ? [particle.x] : []));
  expect(Math.min(...places)).toBeGreaterThanOrEqual(-15);
  expect(Math.min(...places)).toBeLessThan(-12);
  expect(Math.max(...places)).toBeGreaterThan(12);
  expect(Math.max(...places)).toBeLessThanOrEqual(15);
});

it('leaves particles equally far apart behind something that gets faster', () => {
  const placeAt = (time: number) => ({ x: time ** 2 / 1000, y: 0 });
  const births = listBirths(10, 1000, placeAt);
  expect(births).toHaveLength(101);
  for (const [index, bornAt] of births.entries()) {
    expect(Math.abs(placeAt(bornAt).x - index * 10)).toBeLessThan(0.1);
  }
  const interval = Math.min(
    ...births.slice(1).map((bornAt, index) => bornAt - (births[index] ?? 0)),
  );
  const smoke = { ...emitter, count: 1, life: 80, interval };
  const alive = sampleParticles(smoke, 1000, false, births).filter(Boolean);
  // It went 154 pixels in the last 80 ms.
  expect(alive).toHaveLength(16);
});
