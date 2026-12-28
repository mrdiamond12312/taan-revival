/** The value at a time that repeats after `duration`, in straight lines between keys. */
export const sampleTrack = <T extends { at: number }>(
  keys: T[],
  duration: number,
  time: number,
  read: (key: T) => number,
): number => {
  const now = duration > 0 ? time % duration : 0;
  const nextIndex = duration > 0 ? keys.findIndex(({ at }) => at > now) : 0;
  const next = keys.at(nextIndex);
  if (!next) return 0;
  const previous = keys[nextIndex - 1];
  // Before the first key, or after the last one, where `nextIndex` is -1.
  if (!previous) return read(next);
  const share = (now - previous.at) / (next.at - previous.at);
  return read(previous) + (read(next) - read(previous)) * share;
};
