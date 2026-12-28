import type { TDye } from '@taan/game';
import { expect, it } from 'vitest';

import { getSwatch } from '@/helpers/get-swatch';
import { sortDyes } from '@/pages/shop/helpers/sort-dyes';

const make = (id: number, color: number[]): TDye => ({
  id,
  name: '',
  tab: 1,
  palette: btoa(String.fromCharCode(...Array.from({ length: 256 }, () => [...color, 255]).flat())),
});

it('shows the colors by hue from pink on, and the grays last', () => {
  expect(getSwatch(make(1, [200, 100, 50]))).toBe('rgb(200 100 50)');
  const dyes = [
    make(1, [20, 20, 20]),
    make(2, [40, 60, 200]),
    make(3, [220, 220, 220]),
    make(4, [60, 200, 40]),
    make(5, [220, 60, 50]),
    make(6, [235, 90, 160]),
  ];
  expect(sortDyes(dyes).map(({ id }) => id)).toEqual([6, 5, 4, 2, 3, 1]);
});
