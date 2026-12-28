import { expect, it } from 'vitest';

import { canDye, getDyeChoices, isSameDye, PART, type TDye } from '../src';

const make = (id: number, rest: Partial<TDye> = {}): TDye => ({
  id,
  name: '',
  tab: 1,
  palette: '',
  ...rest,
});
const skin = { isSkin: true };
const all = [
  make(1),
  make(2, { tab: 3 }),
  make(3, skin),
  make(4, { ...skin, isPremium: true }),
  make(5, skin),
];
const hat = { type: PART.hat, dyes: [1, 1] };
const idsOf = (item: { type: number; dyes: number[] }) =>
  getDyeChoices(item, 0, all).map(({ id }) => id);

it('offers skins their own colors, and premium ones only to a premium skin', () => {
  expect(idsOf(hat)).toEqual([1, 2]);
  expect(idsOf({ type: PART.head, dyes: [3] })).toEqual([3, 5]);
  expect(idsOf({ type: PART.head, dyes: [4] })).toEqual([3, 4, 5]);
  // One hat has a color of skin from the start.
  expect(idsOf({ type: PART.hat, dyes: [4] })).toEqual([1, 2, 4]);
});

it('takes one known color for each that an item has', () => {
  expect(canDye(hat, [2, 1], all)).toBe(true);
  for (const dyes of [[], [1], [1, 1, 1], [1, 3], [1, 99], [1, NaN]]) {
    expect(canDye(hat, dyes, all)).toBe(false);
  }
  expect(canDye({ type: PART.hat }, [], all)).toBe(true);
  expect(canDye({ type: PART.hat }, [1], all)).toBe(false);
});

it('knows when a color is the one there is', () => {
  expect(isSameDye(hat)).toBe(true);
  expect(isSameDye(hat, [1, 1])).toBe(true);
  expect(isSameDye(hat, [1, 2])).toBe(false);
  expect(isSameDye(hat, [1, 2], [1, 2])).toBe(true);
});
