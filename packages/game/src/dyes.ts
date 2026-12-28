import { PART, type TOutfit } from './characters';

/** A color of the original's table. */
export type TDye = {
  id: number;
  name: string;
  /** Where the shop has it: 1 for the normal ones, 2 for the light ones and 3 for the deep ones. */
  tab: number;
  isSkin?: boolean;
  /** Only for what was sold for cash. */
  isPremium?: boolean;
  /** Its `TPalette`, in base64. */
  palette: string;
};

/** The colors someone chose, by item: one for each that it has. What is left out keeps its own. */
export type TDyes = Partial<Record<number, number[]>>;

/** The skin that everyone has who wears no other. Not one of the table. */
export const DEFAULT_SKIN = 0;

/** What the color at `index` of an item can be. */
export const getDyeChoices = (
  { type, dyes = [] }: Pick<TOutfit, 'type' | 'dyes'>,
  index: number,
  all: readonly TDye[],
): TDye[] => {
  const own = all.find(({ id }) => id === dyes[index]);
  if (!own) return [];
  // That only the skin that was sold for cash has the colors that were is a guess.
  return all.filter(
    (dye) =>
      dye === own ||
      (Boolean(dye.isSkin) === (type === PART.head) && (!dye.isPremium || own.isPremium)),
  );
};

/** Whether an item can have these colors. */
export const canDye = (
  item: Pick<TOutfit, 'type' | 'dyes'>,
  dyes: readonly number[],
  all: readonly TDye[],
): boolean =>
  dyes.length === (item.dyes?.length ?? 0) &&
  dyes.every((dye, index) => getDyeChoices(item, index, all).some(({ id }) => id === dye));

/** Whether an item would look the same. Each may be left out for the item's own colors. */
export const isSameDye = (
  item: Pick<TOutfit, 'dyes'>,
  dyes: readonly number[] = item.dyes ?? [],
  others: readonly number[] = item.dyes ?? [],
): boolean => dyes.join() === others.join();
