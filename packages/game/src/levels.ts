/**
 * How much experience each level takes, from the community's server: the client only shows what
 * it is told. It has badges up to level 102, and ends at 109.
 */
const COSTS = [
  300, 491, 658, 861, 1063, 2000, 2508, 3138, 3892, 4638, 5513, 6517, 7519, 8652, 9918, 11183,
  12582, 14114, 15646, 17312, 19113, 20915, 22851, 24922, 26994, 29201, 31543, 33886, 36365, 38979,
  41594, 44345, 47232, 50119, 53142, 56302, 59462, 62758, 66191, 69624, 73193, 76899, 80605, 84448,
  88427, 92408, 96524, 100777, 105031, 109421, 112434, 115529, 118710, 121978, 125336, 128786,
  132332, 135975, 139712, 143565, 147517, 151579, 155752, 160039, 164445, 168973, 173625, 178405,
  183316, 188363, 193549, 198877, 204352, 209978, 215759, 221699, 227802, 234074, 240518, 247140,
  253943, 260935, 268118, 275500, 283084, 290878, 298886, 307114, 315569, 324257, 333184, 342357,
  351782, 361467, 371418, 381643, 392150, 402946, 414040, 425438, 437151, 449186, 461552, 474259,
  487316, 500732, 514517, 528682, 543237,
];
/** Nobody gets more: the end of the last level. */
export const MAX_EXP = COSTS.reduce((sum, cost) => sum + cost, 0);

/** The level someone with this much experience has, and how far into it they are, from 0 to 1. */
export const getLevelProgress = (exp: number): { level: number; progress: number } => {
  let left = exp;
  for (const [index, cost] of COSTS.entries()) {
    if (left < cost) return { level: index + 1, progress: left / cost };
    left -= cost;
  }
  return { level: COSTS.length, progress: 1 };
};
export const getLevel = (exp: number): number => getLevelProgress(exp).level;
