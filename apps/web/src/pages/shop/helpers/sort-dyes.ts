import type { TDye } from '@taan/game';

import { getSwatch } from '@/helpers/get-swatch';

/** Below this, a color is a gray, which come last. */
const MIN_CHROMA = 24;
/** From the pinks through red, as in the original. Its exact order is not known. */
const FIRST_HUE = 330;

const getOrder = (dye: TDye): number => {
  const [red = 0, green = 0, blue = 0] = (getSwatch(dye).match(/\d+/g) ?? []).map(Number);
  const top = Math.max(red, green, blue);
  const chroma = top - Math.min(red, green, blue);
  if (chroma < MIN_CHROMA) return 1000 - top;
  const sector =
    top === red
      ? (green - blue) / chroma
      : top === green
        ? 2 + (blue - red) / chroma
        : 4 + (red - green) / chroma;
  return (sector * 60 + 720 - FIRST_HUE) % 360;
};

/** By hue, and then the grays from light to dark. */
export const sortDyes = (dyes: readonly TDye[]): TDye[] =>
  dyes
    .map((dye) => ({ dye, order: getOrder(dye) }))
    .sort((a, b) => a.order - b.order)
    .map(({ dye }) => dye);
