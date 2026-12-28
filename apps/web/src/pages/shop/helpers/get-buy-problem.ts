import { getLevel, MAX_BINGO_CARDS } from '@taan/game';

import { t } from '@/helpers/translate';
import type { TOffer } from '@/pages/shop/helpers/get-offers';

export type TBuyer = {
  exp: number;
  gold: number;
  silver: number;
  sex: 1 | 2;
  /** For good. What someone has for a while can be bought again. */
  owned: readonly number[];
  /** Whether it would get other colors than the one that is owned. */
  isRecolored: boolean;
  cardCount: number;
};

type TMoney = { gold: number; silver: number };

/** Which money there is not enough of. */
export const getPoverty = (total: TMoney, own: TMoney): string | undefined => {
  if (own.gold < total.gold) return t('Not enough gold');
  return own.silver < total.silver ? t('Not enough silver') : undefined;
};

/** Why something cannot be a gift, whoever it is for. The server checks the same. */
export const getGiftProblem = ({ kind, level }: TOffer, exp: number): string | undefined => {
  if (kind === 'card' || kind === 'gem') return t('Things for bingo cannot be given');
  return getLevel(exp) < level ? t('Your level is too low') : undefined;
};

/** Why the player cannot buy something. The server checks the same. */
export const getBuyProblem = (
  { kind, id, sex, level, price = 0, isSilver }: TOffer,
  buyer: TBuyer,
): string | undefined => {
  if (kind === 'outfit' && buyer.owned.includes(id) && !buyer.isRecolored)
    return t('You own this already');
  if (sex !== 0 && sex !== buyer.sex) return t('This does not fit your character');
  if (getLevel(buyer.exp) < level) return t('Your level is too low');
  if (kind === 'card' && buyer.cardCount >= MAX_BINGO_CARDS) {
    return t('You have as many cards as you can');
  }
  return isSilver
    ? getPoverty({ gold: 0, silver: price }, buyer)
    : getPoverty({ gold: price, silver: 0 }, buyer);
};
