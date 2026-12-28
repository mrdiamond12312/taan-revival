import type { TReward } from '@taan/game';

const PILES = [1000, 500, 200, 100, 50, 20, 10] as const;

/** The more gold, the larger the pile. */
export const getCardArt = ({ gold }: TReward): string =>
  gold > 0 ? `result-card-gold-${PILES.find((pile) => gold >= pile) ?? 10}` : 'result-card-exp';
