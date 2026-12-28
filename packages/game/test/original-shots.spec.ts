import { expect, it } from 'vitest';

import { WEAPONS } from '../src';
import { distanceToBody, getBlast, getCloseness, homeIn, limitHit } from '../src/shot';
import { FULL_SPEED, getMuzzle, getWindPush, GRAVITY } from '../src/weapons';

import { createTerrain, startMatch } from './helpers';

const cannon = { windFactor: WEAPONS.find(({ id }) => id === 'cannon')?.windFactor ?? NaN };

/** What the original client sent of its cannon shots to an OpenTaan server of our own, 2026-12-27. */
it.each([
  { feet: [181, 974], slope: -12, start: [212, 954] },
  { feet: [204, 972], slope: 37, start: [209, 935] },
  { feet: [227, 963], slope: 0, start: [253, 937] },
  { feet: [250, 969], slope: -50, start: [287, 972] },
] as const)(
  'starts shots on a slope of $slope where the original does',
  ({ feet, slope, start }) => {
    const [x, y] = feet;
    expect(getMuzzle({ x, y, slope, facing: 1 })).toEqual({ x: start[0], y: start[1] });
  },
);

it.each([
  { wind: 5, force: 0.7441727519035339, angle: 34, vx: 1233.8944, vy: -832.272, push: 150 },
  { wind: -3.7, force: 0.8894563913345337, angle: 31, vx: 1524.826, vy: -916.2076, push: -111 },
  { wind: 0.1, force: 0.2957499921321869, angle: 32, vx: 501.6205, vy: -313.4472, push: 3 },
])('flies as the original does in a wind of $wind', ({ wind, force, angle, vx, vy, push }) => {
  const radians = (angle * Math.PI) / 180;
  expect(FULL_SPEED * force * Math.cos(radians)).toBeCloseTo(vx, 2);
  expect(-FULL_SPEED * force * Math.sin(radians)).toBeCloseTo(vy, 2);
  expect(getWindPush(cannon, wind)).toBeCloseTo(push, 6);
  expect(GRAVITY).toBe(800);
});

/** Direct hits on a player's character: its feet, where the ball was then, and the explosion it reported. */
it.each([
  { feet: [875, 654], slope: 4, touch: [852.6, 623.1], blast: [869, 647] },
  { feet: [1225, 667], slope: 0, touch: [1207.1, 628.9], blast: [1220, 658] },
  { feet: [425, 662], slope: 24, touch: [399.8, 623.5], blast: [419, 653] },
  { feet: [1100, 683], slope: -7, touch: [1081, 646.7], blast: [1095, 674] },
  { feet: [700, 675], slope: -7, touch: [678.4, 646.8], blast: [694, 668] },
])('hits and explodes at $blast as the original does', ({ feet, slope, touch, blast }) => {
  const [character] = startMatch(createTerrain(), 1, 2).characters;
  if (!character) throw new Error('No character');
  const [x = NaN, y = NaN] = feet;
  const point = { x: touch[0] ?? NaN, y: touch[1] ?? NaN };
  expect(distanceToBody(point, { ...character, x, y, slope, facing: -1 })).toBeLessThan(4);
  const at = getBlast(point, { x, y });
  expect(Math.abs(at.x - (blast[0] ?? NaN))).toBeLessThan(1.5);
  expect(Math.abs(at.y - (blast[1] ?? NaN))).toBeLessThan(1.5);
});

/** The special shot of its bow, from (207, 671) at 43 degrees: where it turned to the middle of a body, if at all. */
it.each([
  { vx: 506.4623, vy: -472.2836, middle: [698, 670], turn: { at: 568, x: 552, y: 534 } },
  { vx: 463.3126, vy: -432.0458, middle: [556, 655], turn: { at: 500, x: 485, y: 555 } },
  { vx: 585.0829, vy: -545.5984, middle: [898, 673], turn: { at: 806, x: 773, y: 517 } },
  { vx: 445.0287, vy: -414.9959, middle: [425, 662], turn: undefined },
])('turns to $middle as the original does', ({ vx, vy, middle, turn }) => {
  const [character] = startMatch(createTerrain(), 1, 2).characters;
  if (!character) throw new Error('No character');
  const [x = NaN, y = NaN] = middle;
  const enemy = { ...character, x, y: y + 25, slope: 0 };
  const plain = (time: number) => {
    const seconds = (time / 1000) * 1.2;
    return { x: 207 + vx * seconds, y: 671 + vy * seconds + (GRAVITY * seconds ** 2) / 2 };
  };
  const positionAt = homeIn(plain, () => [enemy]);
  if (!turn) {
    expect(positionAt(985)).toEqual(plain(985));
    return;
  }
  expect(Math.hypot(positionAt(turn.at).x - turn.x, positionAt(turn.at).y - turn.y)).toBeLessThan(
    2,
  );
  // It may notice a few milliseconds sooner or later: the original sends the middle in whole pixels.
  expect(positionAt(turn.at - 5)).toEqual(plain(turn.at - 5));
  const end = positionAt(turn.at + 250);
  expect(Math.hypot(end.x - x, end.y - y)).toBeLessThan(5);
});

/** What one missile took from a carrier of a cannon, by where its feet were from the middle of the blast. */
it.each([
  { id: 'cannon', feet: [5, 9], damage: 162 },
  { id: 'cannon', feet: [6, 7], damage: 162 },
  { id: 'paper', feet: [5, 8], damage: 204 },
  { id: 'paper', feet: [3, 11], damage: 211 },
  { id: 'crossbow', feet: [5, 8], damage: 204 },
  { id: 'crossbow', feet: [6, 6], damage: 198 },
  { id: 'dragon', feet: [5, 8], damage: 216 },
])('hurts with the $id at $feet as the original does', ({ id, feet, damage }) => {
  const [character] = startMatch(createTerrain(), 1, 2).characters;
  const weapon = WEAPONS.find((one) => one.id === id);
  const hurtShare = WEAPONS.find((one) => one.id === 'cannon')?.hurtShare ?? NaN;
  if (!character || !weapon) throw new Error('Nobody there');
  const [x = NaN, y = NaN] = feet;
  const closeness = getCloseness(
    { x: 0, y: 0 },
    { ...character, x, y, slope: 0 },
    { ...weapon.crater, art: id },
  );
  const full = (weapon.volley[0]?.damage ?? NaN) * hurtShare;
  expect(Math.abs(full * closeness - damage) / damage).toBeLessThan(0.05);
});

it.each([
  { hits: [209, 222, 213], total: 443 },
  { hits: [217, 214, 211], total: 443 },
  { hits: [215, 213, 61], total: 428 },
  { hits: [214, 126, 210, 213, 212], total: 459 },
  { hits: [201, 189], total: 392 },
])('adds up hits of $hits to $total as the original does', ({ hits, total }) => {
  const sum = hits.reduce((before, hit) => before + limitHit(before, hit), 0);
  expect(Math.abs(sum - total)).toBeLessThan(7);
});
