import { applyCrater, isInCrater, type TCrater, TERRAIN, type TTerrain } from '@taan/game';

/** How far the art's outline reaches past the ground it belongs to. */
const OUTLINE = 4;
const OUTLINE_STEPS = Array.from({ length: OUTLINE * 2 + 1 }, (_, index) => index - OUTLINE);
/** The original draws a new outline this wide around a hole, on the ground that is left. */
const RIM = 5;

/** A square picture of the edge, with the inside of the hole to the right of it. */
export type THoleArt = { size: number; pixels: Uint8ClampedArray };

/**
 * Digs a crater out of `terrain`, and returns what to change in the box around it. To erase: the
 * cells that broke, the outline next to them that would be left hanging in the air, and the rims of
 * older holes, which are where `original` still has ground. To
 * draw: the rim of the hole, from its picture or else in black.
 */
export const digMask = (terrain: TTerrain, crater: TCrater, art?: THoleArt, original = terrain) => {
  const { scale = 1 } = crater;
  const reachX = art ? (art.size / 2) * scale : crater.radiusX + RIM;
  const reachY = art ? (art.size / 2) * scale : crater.radiusY + RIM;
  const middle = crater.y - crater.lift;
  const left = Math.max(0, Math.floor(crater.x - reachX));
  const top = Math.max(0, Math.floor(middle - reachY));
  const width = Math.min(terrain.width, Math.ceil(crater.x + reachX) + 1) - left;
  const height = Math.min(terrain.height, Math.ceil(middle + reachY) + 1) - top;
  if (width <= 0 || height <= 0) return undefined;

  const readBox = ({ cells }: TTerrain) => {
    const box = new Uint8Array(width * height);
    for (let row = 0; row < height; row++) {
      const start = (top + row) * terrain.width + left;
      box.set(cells.subarray(start, start + width), row * width);
    }
    return box;
  };
  const before = readBox(terrain);
  applyCrater(terrain, crater);
  const after = readBox(terrain);
  const untouched = readBox(original);
  const hasBroken = (column: number, row: number) => {
    if (column < 0 || column >= width || row < 0 || row >= height) return false;
    const index = row * width + column;
    return after[index] === TERRAIN.AIR && before[index] !== TERRAIN.AIR;
  };
  const isNearBroken = (column: number, row: number) =>
    OUTLINE_STEPS.some((step) => hasBroken(column, row + step) || hasBroken(column + step, row));

  const isErased = new Uint8Array(width * height);
  const rim = new Uint8ClampedArray(width * height * 4);
  // Plain numbers and loops: this runs for every pixel, for up to twenty missiles in one frame.
  for (let row = 0, index = 0; row < height; row++) {
    for (let column = 0; column < width; column++, index++) {
      const isAir = after[index] === TERRAIN.AIR;
      const wasGround = before[index] === TERRAIN.DESTRUCTIBLE;
      if (!isAir && !wasGround) continue;

      // Where the cell is in the picture: the edge, and as far to the right again the inside.
      let artAt = -1;
      if (art) {
        const artColumn = Math.floor((left + column - crater.x) / scale + art.size / 2);
        const artRow = Math.floor((top + row - middle) / scale + art.size / 2);
        const isInArt = artColumn >= 0 && artColumn < art.size && artRow >= 0 && artRow < art.size;
        if (isInArt) artAt = (artRow * art.size * 2 + artColumn) * 4;
      }
      if (isAir) {
        const isInside = art
          ? artAt >= 0 && (art.pixels[artAt + art.size * 4 + 3] ?? 0) > 0
          : isInCrater(crater, left + column, top + row);
        const hasArt = untouched[index] !== TERRAIN.AIR;
        if (isInside && (hasArt || isNearBroken(column, row))) isErased[index] = 1;
      }
      if (!wasGround) continue;
      // The edge in the picture is rough: some of it is on cells that broke.
      if (art) {
        for (let channel = 0; artAt >= 0 && channel < 4; channel++) {
          rim[index * 4 + channel] = art.pixels[artAt + channel] ?? 0;
        }
      } else if (!isAir && isInCrater(crater, left + column, top + row, RIM)) {
        rim[index * 4 + 3] = 255;
      }
    }
  }
  return { left, top, width, height, isErased, rim };
};
