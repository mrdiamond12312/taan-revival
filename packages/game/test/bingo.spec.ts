import { expect, it } from 'vitest';

import { drawReward, getFullLines, isCardComplete, type TBingoCard } from '../src';

/** Three by three: a ring at the lower left, a free cell in the middle, and gems. */
const card = (lines: number): TBingoCard => ({
  id: 1,
  name: 'Test',
  about: '',
  level: 1,
  size: 3,
  lines,
  sex: 0,
  cells: Array.from({ length: 9 }, (_, index) => ({
    kind: index === 6 ? 'ring' : index === 4 ? 'free' : 'gem',
    itemId: 906,
  })),
  rewards: [],
});

it('counts rows, columns and both diagonals, with free cells as full', () => {
  expect(getFullLines(card(1), [])).toEqual([]);
  expect(getFullLines(card(1), [3, 5])).toEqual([[3, 4, 5]]);
  expect(getFullLines(card(1), [1, 7])).toEqual([[1, 4, 7]]);
  expect(getFullLines(card(1), [0, 8])).toEqual([[0, 4, 8]]);
  expect(getFullLines(card(1), [2, 6])).toEqual([[2, 4, 6]]);
  expect(getFullLines(card(1), [0, 1, 2, 3, 5, 6, 7, 8])).toHaveLength(8);
});

it('is complete with enough lines, and only with its ring', () => {
  expect(isCardComplete(card(1), [3, 5])).toBe(false);
  expect(isCardComplete(card(1), [3, 5, 6])).toBe(true);
  expect(isCardComplete(card(2), [3, 5, 6])).toBe(false);
  expect(isCardComplete(card(2), [2, 3, 5, 6])).toBe(true);
});

it('draws rewards by their weight', () => {
  const rewards = [80, 15, 5].map((weight, itemId) => ({ itemId, weight, count: 1 }));
  const draw = (random: number) => drawReward(rewards, () => random)?.itemId;
  expect([0, 0.79, 0.8, 0.94, 0.95, 0.999].map(draw)).toEqual([0, 0, 1, 1, 2, 2]);
  expect(drawReward([], () => 0)).toBeUndefined();
});
