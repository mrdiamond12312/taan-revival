import { expect, it } from 'vitest';

import {
  joinProgress,
  watchLoading,
} from '@/pages/match/components/MatchBoard/helpers/watch-loading';

it('counts what is loaded, what failed too, over all parts', async () => {
  const shares: number[] = [];
  const onProgress = joinProgress(['sounds', 'art'], (share) => shares.push(share));
  const failed = Promise.reject(new Error('Missing'));
  watchLoading([Promise.resolve(), failed], onProgress.sounds);
  await Promise.allSettled([failed]);
  await Promise.resolve();
  expect(shares).toEqual([0.25, 0.5]);
  onProgress.art(1);
  expect(shares.at(-1)).toBe(1);
});
