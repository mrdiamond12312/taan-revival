const DAY = 24 * 60 * 60 * 1000;
/** 3:00 in Vietnam, as the original's text says, in milliseconds after midnight UTC. */
const UPDATE_TIME = 20 * 60 * 60 * 1000;

/** When the ranking should last have been updated, and when it is next. */
export const getUpdateTimes = (now: number): { last: number; next: number } => {
  const last = Math.floor((now - UPDATE_TIME) / DAY) * DAY + UPDATE_TIME;
  return { last, next: last + DAY };
};
