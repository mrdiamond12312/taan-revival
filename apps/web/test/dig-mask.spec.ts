import { TERRAIN } from '@taan/game';
import { expect, it } from 'vitest';

import { digMask } from '@/pages/match/components/MatchBoard/helpers/dig-mask';

it('breaks only destructible ground, once, and keeps to the map', () => {
  const { AIR, DESTRUCTIBLE, SOLID } = TERRAIN;
  const top = [AIR, SOLID, DESTRUCTIBLE];
  const bottom = [DESTRUCTIBLE, DESTRUCTIBLE, DESTRUCTIBLE];
  const terrain = { width: 3, height: 2, cells: new Uint8Array([...top, ...bottom]) };
  const crater = { art: '', x: 0, y: 0, radiusX: 1, radiusY: 1, lift: 0, fade: 0.45 };

  // The top left cell and the one below it; the rim takes what is left around them.
  const mask = digMask(terrain, crater);
  const rimOf = (rim: Uint8ClampedArray) => Array.from(rim).filter((_, at) => at % 4 === 3);
  expect(mask && { ...mask, rim: rimOf(mask.rim) }).toEqual({
    left: 0,
    top: 0,
    width: 3,
    height: 2,
    isErased: Uint8Array.from([1, 0, 0, 1, 0, 0]),
    rim: [0, 0, 255, 0, 255, 255],
  });
  expect(digMask(terrain, crater)?.isErased).not.toContain(1);
  expect(
    digMask(terrain, { art: '', x: 50, y: 50, radiusX: 3, radiusY: 3, lift: 0, fade: 0.45 }),
  ).toBeUndefined();
});

it('erases the outline above the ground it breaks, but not art high in the air', () => {
  const { AIR, DESTRUCTIBLE } = TERRAIN;
  // One column: ten pixels of air above ten of ground.
  const cells = Uint8Array.from({ length: 20 }, (_, row) => (row < 10 ? AIR : DESTRUCTIBLE));
  const crater = { art: '', x: 0, y: 12, radiusX: 8, radiusY: 8, lift: 2, fade: 0.45 };
  const mask = digMask({ width: 1, height: 20, cells }, crater);

  const erasedRows = Array.from(mask?.isErased ?? []).flatMap((isErased, row) =>
    isErased ? [(mask?.top ?? 0) + row] : [],
  );
  expect(erasedRows).toEqual([6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18]);
});

it('draws the edge of the picture only on the ground, and erases only its inside', () => {
  const { AIR, DESTRUCTIBLE } = TERRAIN;
  // Two rows of air above two of ground.
  const cells = Uint8Array.from({ length: 16 }, (_, index) => (index < 8 ? AIR : DESTRUCTIBLE));
  // A red edge everywhere but in the middle four pixels, which are the inside.
  const size = 4;
  const pixels = new Uint8ClampedArray(size * size * 2 * 4);
  for (let row = 0; row < size; row++) {
    for (let column = 0; column < size; column++) {
      const isInside = [1, 2].includes(row) && [1, 2].includes(column);
      const at = (row * size * 2 + column + (isInside ? size : 0)) * 4;
      pixels.set([255, 0, 0, 200], at);
    }
  }
  const crater = { art: '', x: 2, y: 2, radiusX: 2, radiusY: 2, lift: 0, fade: 0.45 };
  const mask = digMask({ width: 4, height: 4, cells }, crater, { size, pixels });
  const erased = Array.from(mask?.isErased ?? []).flatMap((isErased, index) =>
    isErased ? [index] : [],
  );
  expect(erased).toEqual([5, 6, 9, 10]);
  const edge = Array.from({ length: 16 }, (_, i) => i).filter((i) => mask?.rim[i * 4 + 3] === 200);
  expect(edge).toEqual([8, 11, 12, 13, 14, 15]);
});

it('erases the rim an older hole left in the air', () => {
  const { AIR, DESTRUCTIBLE } = TERRAIN;
  const original = { width: 9, height: 1, cells: new Uint8Array(9).fill(DESTRUCTIBLE) };
  // All but the last cell were dug before.
  const cells = Uint8Array.from({ length: 9 }, (_, x) => (x < 8 ? AIR : DESTRUCTIBLE));
  const crater = { art: '', x: 4, y: 0, radiusX: 4, radiusY: 4, lift: 0, fade: 0.45 };
  const dig = (untouched?: typeof original) =>
    digMask({ width: 9, height: 1, cells: cells.slice() }, crater, undefined, untouched)
      ?.isErased[0];
  expect(dig()).toBe(0);
  expect(dig(original)).toBe(1);
});

it('stretches the picture for a hole that is larger than it', () => {
  // All of it is the inside.
  const pixels = new Uint8ClampedArray(4 * 4 * 2 * 4).fill(255);
  const cells = new Uint8Array(12 * 12).fill(TERRAIN.DESTRUCTIBLE);
  const crater = { art: '', x: 6, y: 6, radiusX: 4, radiusY: 4, lift: 0, fade: 0.45 };
  const dig = (scale?: number) =>
    digMask(
      { width: 12, height: 12, cells: cells.slice() },
      { ...crater, scale },
      { size: 4, pixels },
    );
  const count = (mask: ReturnType<typeof dig>) => mask?.isErased.filter(Boolean).length ?? 0;
  expect(count(dig())).toBeLessThanOrEqual(16);
  expect(count(dig(2))).toBeGreaterThan(40);
});
