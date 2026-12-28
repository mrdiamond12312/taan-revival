import type { TMatchState } from './match';

/** The next number from 0 up to, not including, 1. Moves `state.seed` on (mulberry32). */
export const drawRandom = (state: Pick<TMatchState, 'seed'>): number => {
  state.seed = (state.seed + 0x6d2b79f5) >>> 0;
  let mixed = state.seed;
  mixed = Math.imul(mixed ^ (mixed >>> 15), mixed | 1);
  mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
  return ((mixed ^ (mixed >>> 14)) >>> 0) / 2 ** 32;
};
