import { expect, it } from 'vitest';

import { getDirection } from '@/pages/match/components/MatchBoard/components/DirectionPad/helpers/get-direction';

it('takes the nearest arrow, also from outside the pad, and none in the middle', () => {
  expect(getDirection(-0.6, 0.2, undefined)).toBe('left');
  expect(getDirection(1.8, 0.5, undefined)).toBe('right');
  expect(getDirection(0.1, -0.7, undefined)).toBe('up');
  expect(getDirection(0.1, 0.7, undefined)).toBe('down');
  expect(getDirection(0.1, 0.1, 'left')).toBeUndefined();
});

it('stays with an arrow until the finger is clearly at another', () => {
  expect(getDirection(0.5, -0.6, 'right')).toBe('right');
  expect(getDirection(0.5, -0.6, 'up')).toBe('up');
  expect(getDirection(0.4, -0.7, 'right')).toBe('up');
  expect(getDirection(-0.5, 0, 'right')).toBe('left');
});
