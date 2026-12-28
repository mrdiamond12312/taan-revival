import { getLines, isCellFull, type TBingoCard } from '@taan/game';

/** The empty cell for an item whose line is the closest to full; undefined when none takes it. */
export const pickCell = (
  card: TBingoCard,
  filled: readonly number[],
  itemId: number,
): number | undefined => {
  const lines = getLines(card.size);
  const countMissing = (line: number[]) =>
    line.filter((index) => !isCellFull(card, filled, index)).length;
  const getDistance = (cell: number) =>
    Math.min(...lines.filter((line) => line.includes(cell)).map(countMissing));
  return card.cells
    .flatMap((cell, index) =>
      cell.itemId === itemId && !isCellFull(card, filled, index) ? [index] : [],
    )
    .sort((a, b) => getDistance(a) - getDistance(b))[0];
};
