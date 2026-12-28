import type { TMapFrame, TMapSprite } from '@taan/game';

type TSize = { width: number; height: number };

const WRAP_TOLERANCE = 0.001;

/** The last frame that has started by now. */
export const getFrameIndex = (frames: TMapFrame[], duration: number, time: number) =>
  Math.max(
    0,
    frames.findLastIndex(({ at }) => at <= (duration > 0 ? time % duration : 0)),
  );

/** The first pictures of a texture, row by row, for particles that each keep one of them. */
export const listFrames = (
  { frameWidth, frameHeight }: Pick<TMapSprite, 'frameWidth' | 'frameHeight'>,
  count: number,
): TMapFrame[] => {
  const columns = Math.max(1, Math.round(1 / frameWidth));
  return Array.from({ length: count }, (_, index) => ({
    at: 0,
    x: (index % columns) * frameWidth,
    y: Math.floor(index / columns) * frameHeight,
  }));
};

/** Where each frame is on the texture, in whole texels, and on which axes any runs past its edge. */
export const getFrameRegions = (
  { frames, frameWidth, frameHeight }: Pick<TMapSprite, 'frames' | 'frameWidth' | 'frameHeight'>,
  texture: TSize,
) => {
  const width = Math.max(1, Math.round(frameWidth * texture.width));
  const height = Math.max(1, Math.round(frameHeight * texture.height));
  const wrap = (value: number) => {
    const wrapped = value - Math.floor(value);
    return wrapped > 1 - WRAP_TOLERANCE ? 0 : wrapped;
  };
  const regions = frames.map(({ x, y }) => ({
    x: Math.round(wrap(x) * texture.width),
    y: Math.round(wrap(y) * texture.height),
    width,
    height,
  }));
  // One texel of rounding must not turn on repeating, which bleeds the opposite edge in.
  const isRepeatedX = regions.some(({ x }) => x + width > texture.width + 1);
  const isRepeatedY = regions.some(({ y }) => y + height > texture.height + 1);
  return { regions, isRepeatedX, isRepeatedY };
};
