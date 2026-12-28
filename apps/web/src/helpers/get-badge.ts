/** Every level after this has the same badge, the last one. */
const LAST_BADGE = 102;

export const getBadge = (level: number) => Math.min(level, LAST_BADGE + 1);
