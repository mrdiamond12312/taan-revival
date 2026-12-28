import type { TGoods, TOutfit } from './characters';

/*
 * Bingo as the original has it: the cards, what fills them and what they give are from its table
 * `data09.0m`, and how they are played is as the documentation of
 * https://github.com/ILPAL/opentaan-server tells it.
 */

/** A free cell counts as full, and `itemId` is what fills any other. */
export type TBingoCell = { kind: 'gem' | 'free' | 'ring'; itemId: number };
/** `weight` is how likely it is against the others of the card. */
export type TBingoReward = { itemId: number; weight: number; count: number };
export type TBingoCard = TGoods & {
  about: string;
  /** Cells across and down. */
  size: number;
  /** How many full lines it takes. */
  lines: number;
  sex: TOutfit['sex'];
  /** Row by row. */
  cells: TBingoCell[];
  rewards: TBingoReward[];
};
export type TBingoCatalog = { cards: TBingoCard[]; gems: TGoods[] };

export const MAX_BINGO_CARDS = 10;
export const MAX_GEMS_BOUGHT = 99;
/** The gem that comes with what the original sells for cash. No shop has it. */
export const RUBY_ID = 909;

export const isCellFull = (card: TBingoCard, filled: readonly number[], index: number): boolean =>
  card.cells[index]?.kind === 'free' || filled.includes(index);

/** The rows, the columns and the two diagonals, each as its cells. */
export const getLines = (size: number): number[][] => {
  const along = Array.from({ length: size }, (_, index) => index);
  return [
    ...along.map((row) => along.map((column) => row * size + column)),
    ...along.map((column) => along.map((row) => row * size + column)),
    along.map((step) => step * (size + 1)),
    along.map((step) => (step + 1) * (size - 1)),
  ];
};

export const getFullLines = (card: TBingoCard, filled: readonly number[]): number[][] =>
  getLines(card.size).filter((line) => line.every((index) => isCellFull(card, filled, index)));

/** Enough lines, and every ring in its place, whether in a line or not. */
export const isCardComplete = (card: TBingoCard, filled: readonly number[]): boolean =>
  card.cells.every(({ kind }, index) => kind !== 'ring' || filled.includes(index)) &&
  getFullLines(card, filled).length >= card.lines;

/** Which reward a card gets when it is bought. `random` gives 0 to 1, without 1. */
export const drawReward = (
  rewards: readonly TBingoReward[],
  random: () => number,
): TBingoReward | undefined => {
  let left = random() * rewards.reduce((sum, { weight }) => sum + weight, 0);
  return rewards.find(({ weight }) => (left -= weight) < 0);
};
