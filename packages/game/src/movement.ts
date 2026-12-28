import type { TCharacter, TMatchEvent, TMatchState, TTerrain } from './match';
import { findGround, isGround } from './terrain';

/*
 * Walking, climbing and leaning are measured in the original on the bridge (`horrorbeach`); falling
 * is an estimate.
 */

/** Pixels to the side per second, as fast uphill as downhill. */
export const WALK_SPEED = 50;
const FALL_GRAVITY = 1200;
/** On the bridge anyone gets up the ropes next to a spawn, but not up the horn, a wall of 18 pixels. */
const MAX_LEDGE = 14;
/**
 * What stops a walker: there, 16 up within 12 across were climbed, and 19 within 13 were not. In a hole
 * in the `jungle` the original stopped by the same numbers, up from where the body rests.
 */
const SLOPE = { across: 13, up: 17 };
/** A longer drop than this in one pixel is a fall, which ends the walk. */
const MAX_STEP_DOWN = 10;

/** How far to each side of the feet the body lies on the ground. */
const BODY_REACH = 13;
/**
 * How far up and down the ground next to the feet is looked for: a share of the way to the side, and
 * never more than so many pixels, or a wall or cliff would lay the body flat. The original leans at
 * least 50 degrees (its shots on `horrorbeach`); where it stops is not measured.
 */
const SURFACE_REACH = { share: 4, most: 26 };

type TPlace = Pick<TCharacter, 'x' | 'y'>;

/** The surface next to the feet, or the end of the reach. */
const findSurface = (terrain: TTerrain, { x, y }: TPlace, offset: number): number => {
  const reach = Math.min(Math.abs(offset) * SURFACE_REACH.share, SURFACE_REACH.most);
  for (let row = y - reach; row < y + reach; row++) {
    if (isGround(terrain, x + offset, row)) return row;
  }
  return y + reach;
};

/**
 * How a body lies there: like a board that rests on one point to the left and one to the right. On a
 * peak it could tip either way, and stays halfway. In a dip it is `lift` pixels above the feet, which
 * is where the original has its feet: 17 places it logged fit within 1.5 pixels.
 */
const findRest = (terrain: TTerrain, place: TPlace): { slope: number; lift: number } => {
  const sides = [-1, 1].map((side) =>
    Array.from({ length: BODY_REACH }, (_, index) => {
      const across = index + 1;
      return { across, drop: findSurface(terrain, place, side * across) - place.y };
    }),
  );
  const [left = [], right = []] = sides;
  const [toLeft = 0, toRight = 0] = sides.map((side) =>
    Math.min(...side.map(({ across, drop }) => drop / across)),
  );
  let slope = (Math.atan(toLeft) - Math.atan(toRight)) / 2;
  let deepest = 0;
  if (toLeft + toRight < 0) {
    // In a dip: of all lines from left to right, the highest above the feet lies on the ground.
    for (const start of left) {
      for (const end of right) {
        const width = start.across + end.across;
        const middle = (start.drop * end.across + end.drop * start.across) / width;
        if (middle >= deepest) continue;
        deepest = middle;
        slope = Math.atan((start.drop - end.drop) / width);
      }
    }
  }
  // Plus 0, as JSON has no -0.
  return { slope: Math.round((slope * 180) / Math.PI) + 0, lift: -deepest };
};

export const findSlope = (terrain: TTerrain, place: TPlace): number =>
  findRest(terrain, place).slope;

const isTooSteep = (
  terrain: TTerrain,
  { x, y }: TPlace,
  direction: TCharacter['facing'],
): boolean => {
  const isBlocked = (from: number) =>
    isGround(terrain, x + direction * SLOPE.across, from - SLOPE.up);
  // The feet first: where the body rests takes long to find, and is never lower.
  return isBlocked(y) && isBlocked(y - Math.round(findRest(terrain, { x, y }).lift));
};

/** Turns everyone to the ground below them. Scarecrows always stand upright. */
export const leanOnGround = (state: TMatchState, terrain: TTerrain): void => {
  for (const character of state.characters) {
    if (character.health === 0 || character.monsterId) continue;
    character.slope = findSlope(terrain, character);
  }
};

// shortcut: only the feet meet the terrain, check the body's height if walking through low ceilings shows.
const findStep = (
  terrain: TTerrain,
  place: TCharacter,
  direction: TCharacter['facing'],
): number | undefined => {
  const { y } = place;
  const x = place.x + direction;
  if (x < 0 || x >= terrain.width) return undefined;
  if (isTooSteep(terrain, place, direction)) return undefined;
  if (!isGround(terrain, x, y)) return findGround(terrain, x, y) ?? terrain.height;
  let top = y;
  while (isGround(terrain, x, top - 1)) {
    top--;
    if (y - top > MAX_LEDGE) return undefined;
  }
  return top;
};

type TFall = { from: number; event: Extract<TMatchEvent, { type: 'fall' }>; isDeep: boolean };
/** Who fell during an action, by id. Their `y` is where they end up from the moment they fall. */
export type TFalls = Map<string, TFall>;

const getFallTime = (height: number): number =>
  Math.round(Math.sqrt((2 * height) / FALL_GRAVITY) * 1000);

/** How high the feet are at a time, which may be in the middle of a fall. */
export const getHeightAt = (falls: TFalls, { id, y }: TCharacter, time: number): number => {
  const fall = falls.get(id);
  if (!fall) return y;
  const { at, duration } = fall.event;
  const progress = Math.min(1, Math.max(0, (time - at) / duration));
  return fall.from + (y - fall.from) * progress ** 2;
};

/** Drops a character that has nothing under its feet, or farther if it is falling already. */
export const dropCharacter = (
  terrain: TTerrain,
  character: TCharacter,
  at: number,
  events: TMatchEvent[],
  falls: TFalls,
): void => {
  const ground = findGround(terrain, character.x, character.y);
  if (ground === character.y) return;

  const y = ground ?? terrain.height;
  const isDeep = ground === undefined;
  const current = falls.get(character.id);
  if (current && at < current.event.at + current.event.duration) {
    Object.assign(current.event, { y, duration: getFallTime(y - current.from) });
    current.isDeep = isDeep;
  } else {
    const { id, x } = character;
    const duration = getFallTime(y - character.y);
    const event: TFall['event'] = { type: 'fall', at, id, x, y, duration };
    falls.set(id, { from: character.y, event, isDeep });
    events.push(event);
  }
  character.y = y;
};

/** Whoever fell off the map dies there. */
export const endFalls = (characters: TCharacter[], falls: TFalls, events: TMatchEvent[]): void => {
  for (const { event, isDeep } of falls.values()) {
    const character = characters.find(({ id }) => id === event.id);
    if (!isDeep || !character || character.health === 0) continue;
    character.health = 0;
    events.push({ type: 'death', at: event.at + event.duration, id: event.id });
  }
};

/** A fall on its own, outside a volley. */
export const fall = (
  terrain: TTerrain,
  character: TCharacter,
  at: number,
  events: TMatchEvent[],
): void => {
  const falls: TFalls = new Map();
  dropCharacter(terrain, character, at, events, falls);
  endFalls([character], falls, events);
};

/** Walks until the distance, the stamina or the way ends. */
export const walk = (
  terrain: TTerrain,
  character: TCharacter,
  direction: TCharacter['facing'],
  distance: number,
  events: TMatchEvent[],
): void => {
  character.facing = direction;
  const path = [{ x: character.x, y: character.y }];
  const steps = Math.min(Math.ceil(distance), character.stamina);
  for (let step = 0; step < steps; step++) {
    const y = findStep(terrain, character, direction);
    if (y === undefined) break;
    const isFalling = y - character.y > MAX_STEP_DOWN;
    character.x += direction;
    if (!isFalling) character.y = y;
    character.stamina--;
    path.push({ x: character.x, y: character.y });
    if (isFalling) break;
  }
  if (path.length === 1) return;

  const duration = Math.round(((path.length - 1) / WALK_SPEED) * 1000);
  events.push({ type: 'walk', at: 0, id: character.id, path, duration });
  fall(terrain, character, duration, events);
};
