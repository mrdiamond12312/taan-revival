import type { TMatchEvent } from './match';

type TPoint = { x: number; y: number };
/** `x` and `y` of the first point, then how far each next one is, all in tenths of a pixel. */
type TPacked<T> = T extends { path: TPoint[] } ? Omit<T, 'path'> & { path: number[] } : T;
/** As it is sent. Paths are most of all that a match sends, and only for show: no rule reads them. */
export type TPackedEvent = TPacked<TMatchEvent>;

const PRECISION = 10;

const packPath = (path: TPoint[]): number[] => {
  let last = { x: 0, y: 0 };
  return path.flatMap((point) => {
    // From where the last one was rounded to, so that the errors do not add up.
    const next = { x: Math.round(point.x * PRECISION), y: Math.round(point.y * PRECISION) };
    const step = [next.x - last.x, next.y - last.y];
    last = next;
    return step;
  });
};

const unpackPath = (packed: number[]): TPoint[] => {
  let [x, y] = [0, 0];
  return Array.from({ length: packed.length / 2 }, (_, index) => {
    x += packed[2 * index] ?? 0;
    y += packed[2 * index + 1] ?? 0;
    return { x: x / PRECISION, y: y / PRECISION };
  });
};

export const packEvents = (events: TMatchEvent[]): TPackedEvent[] =>
  events.map((event) => ('path' in event ? { ...event, path: packPath(event.path) } : event));

export const unpackEvents = (events: TPackedEvent[]): TMatchEvent[] =>
  events.map((event) => ('path' in event ? { ...event, path: unpackPath(event.path) } : event));
