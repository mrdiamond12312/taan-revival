import type { TDye } from '@taan/game';

/** The shade closest to the swatches in a picture of the original's shop. */
const SHADE = 124;
/** Skin is lit more brightly than clothes. */
const SKIN_SHADE = 200;

/** The color that stands for a dye. */
export const getSwatch = ({ palette, isSkin }: TDye): string => {
  const at = (isSkin ? SKIN_SHADE : SHADE) * 4;
  const [red, green, blue] = Array.from(atob(palette).slice(at, at + 3), (c) => c.charCodeAt(0));
  return `rgb(${red} ${green} ${blue})`;
};
