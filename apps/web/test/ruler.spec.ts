import { expect, it } from 'vitest';

import { getTicks } from '@/pages/match/components/MatchBoard/components/Ruler/helpers/get-ticks';

it('divides the screen into parts and steps', () => {
  const ticks = getTicks(10, 2);
  expect(ticks).toHaveLength(21);
  expect(ticks.slice(0, 3)).toEqual([
    { at: 0, value: 0, kind: 'part' },
    { at: 0.05, value: 0.5, kind: 'half' },
    { at: 0.1, value: 1, kind: 'part' },
  ]);
  expect(ticks.at(-1)).toEqual({ at: 1, value: 10, kind: 'part' });
  expect(getTicks(1, 5).map(({ kind }) => kind)).not.toContain('half');
});
