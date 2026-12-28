import type { TReward } from './rewards';

/*
 * The cards after a match: everyone who saw it to its end turns one over. The numbers are those
 * of the community's server, but for the gold.
 */
export const RESULT_CARDS = 8;
/** The chance of one kind against the other. */
const WEIGHTS: TReward = { exp: 30, gold: 60 };
/** What a card of gold has, as the team of the server the user plays on announced. The odds are not known. */
const GOLD_VALUES = [10, 20, 50, 100, 200, 500, 1000];
/** The experience, in percent of what the match paid without any bonus. */
const SHARE = { min: 40, max: 120 };
const MIN_EXP = 20;

/** What is on someone's card, whichever they turn over. `random` gives 0 to 1, without 1. */
export const drawCard = (pay: TReward, random: () => number): TReward => {
  if (random() * (WEIGHTS.gold + WEIGHTS.exp) < WEIGHTS.gold) {
    return { exp: 0, gold: GOLD_VALUES[Math.floor(random() * GOLD_VALUES.length)] ?? 0 };
  }
  const percent = SHARE.min + Math.floor(random() * (SHARE.max - SHARE.min + 1));
  return { exp: Math.max(MIN_EXP, Math.floor((pay.exp * percent) / 100)), gold: 0 };
};
