export type TDirection = 'left' | 'right' | 'up' | 'down';

/** Of the radius: the middle, where a finger rests without doing anything. */
const REST = 0.22;
/** How much further the other axis has to go to take over, so that a finger between two arrows does
 * not walk and aim in turns. */
const STICKINESS = 1.4;

/** Which arrow a finger means, from the middle of the pad in radii. Outside of it counts too. */
export const getDirection = (
  x: number,
  y: number,
  current: TDirection | undefined,
): TDirection | undefined => {
  if (Math.hypot(x, y) < REST) return undefined;
  const isLevel = current === 'left' || current === 'right';
  const across = Math.abs(x) * (isLevel ? STICKINESS : 1);
  const along = Math.abs(y) * (current && !isLevel ? STICKINESS : 1);
  if (across > along) return x < 0 ? 'left' : 'right';
  return y < 0 ? 'up' : 'down';
};
