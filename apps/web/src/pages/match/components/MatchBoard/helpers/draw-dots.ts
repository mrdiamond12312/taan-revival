import type { TPoint } from '@/game/camera';

/** Points for an SVG path whose line has square ends. */
export const drawDots = (points: TPoint[]): string =>
  points.map(({ x, y }) => `M${x} ${y}h0`).join('');
