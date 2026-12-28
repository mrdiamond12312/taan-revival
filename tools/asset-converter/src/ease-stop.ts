type TKey = { at: number; value: number };

const STEPS = 8;

/**
 * Lets a turn that stops dead slow down instead, to end at the same angle. The slowing takes as
 * long as the turn did, around the moment it used to stop. Others stay as they are.
 */
export const easeStop = (keys: TKey[]): TKey[] => {
  const index = keys.findIndex(({ value }, i) => {
    const [before, after] = [keys[i - 1], keys[i + 1]];
    return before && after && before.value !== value && after.value === value;
  });
  const [start, stop] = [keys[index - 1], keys[index]];
  if (!start || !stop) return keys;

  const time = stop.at - start.at;
  const angle = stop.value - start.value;
  const slowing = Array.from({ length: STEPS + 1 }, (_, step) => {
    const progress = step / STEPS;
    return {
      at: Math.round(start.at + time * (0.5 + progress)),
      value: start.value + angle * (0.5 + progress - progress ** 2 / 2),
    };
  });
  const end = start.at + time * 1.5;
  return [...keys.slice(0, index), ...slowing, ...keys.slice(index).filter(({ at }) => at > end)];
};
