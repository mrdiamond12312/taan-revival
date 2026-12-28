import { TERRAIN } from './map';
import type { TCrater, TTerrain } from './match';

/** Everything outside the map is air. */
export const isGround = ({ width, height, cells }: TTerrain, x: number, y: number): boolean => {
  const column = Math.floor(x);
  const row = Math.floor(y);
  if (column < 0 || column >= width || row < 0 || row >= height) return false;
  return cells[row * width + column] !== TERRAIN.AIR;
};

/** Ground that no hole takes away. */
export const isSolid = ({ width, cells }: TTerrain, x: number, y: number): boolean =>
  cells[Math.floor(y) * width + Math.floor(x)] === TERRAIN.SOLID;

/** Pixels around a point that tell which way the ground there faces. */
const NORMAL_RANGE = 6;
/** Away from the ground around a point, one pixel long; straight up where it is the same all around. */
export const getNormal = (terrain: TTerrain, x: number, y: number): { x: number; y: number } => {
  let [across, down] = [0, 0];
  for (let row = -NORMAL_RANGE; row <= NORMAL_RANGE; row++) {
    for (let column = -NORMAL_RANGE; column <= NORMAL_RANGE; column++) {
      if (column ** 2 + row ** 2 > NORMAL_RANGE ** 2) continue;
      if (!isGround(terrain, x + column, y + row)) continue;
      across -= column;
      down -= row;
    }
  }
  const length = Math.hypot(across, down);
  return length === 0 ? { x: 0, y: -1 } : { x: across / length, y: down / length };
};

/** The first ground at or below a point, where feet rest; undefined over a bottomless drop. */
export const findGround = (terrain: TTerrain, x: number, y: number): number | undefined => {
  for (let row = Math.max(0, y); row < terrain.height; row++) {
    if (isGround(terrain, x, row)) return row;
  }
  return undefined;
};

/** Whether a point is in a hole one unit large to each side. */
const SHAPES: Record<'ellipse' | NonNullable<TCrater['shape']>, (x: number, y: number) => boolean> =
  {
    ellipse: (x, y) => x ** 2 + y ** 2 <= 1,
    /** Round bites next to each other, not all as large, with a ragged edge. */
    bubbles: (x, y) => {
      const angle = Math.atan2(y, x);
      const bites = 0.14 * Math.abs(Math.cos(3.5 * angle + 0.6)) + 0.06 * Math.sin(2 * angle + 1);
      const rough = 0.015 * Math.sin(29 * angle) + 0.012 * Math.sin(47 * angle + 2);
      return x ** 2 + y ** 2 <= (0.78 + bites + rough) ** 2;
    },
    /**
     * Flat above and below, so its floor is level. The upper half is regular when it is .866 as high as
     * wide; the lower sides rise by less, about 47 degrees, or nobody could climb them.
     */
    hexagon: (x, y) => Math.abs(y) <= 1 && Math.abs(x) <= 1 - Math.abs(y) * (y > 0 ? 0.8 : 0.5),
  };

/** `margin` widens it on all sides. */
export const isInCrater = (
  { x, y, radiusX, radiusY, lift, shape }: TCrater,
  column: number,
  row: number,
  margin = 0,
): boolean =>
  SHAPES[shape ?? 'ellipse'](
    (column - x) / (radiusX + margin),
    (row - y + lift) / (radiusY + margin),
  );

/**
 * Digs a hole by changing `terrain.cells`. SOLID cells never break. `applyAction` has already
 * done this for the craters it returns, so call it only on a terrain that action did not touch:
 * the client's copy during playback, or a fresh one rebuilt from `state.craters`.
 */
export const applyCrater = ({ width, height, cells }: TTerrain, crater: TCrater): void => {
  const { x, radiusX, radiusY } = crater;
  const y = crater.y - crater.lift;
  for (let row = Math.max(0, y - radiusY); row <= Math.min(height - 1, y + radiusY); row++) {
    for (
      let column = Math.max(0, x - radiusX);
      column <= Math.min(width - 1, x + radiusX);
      column++
    ) {
      const index = row * width + column;
      if (cells[index] === TERRAIN.DESTRUCTIBLE && isInCrater(crater, column, row)) {
        cells[index] = TERRAIN.AIR;
      }
    }
  }
};
