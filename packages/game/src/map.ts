export const TERRAIN = { AIR: 0, DESTRUCTIBLE: 1, SOLID: 2 } as const;

export type TBlendMode = 'normal' | 'add';

/** The part of its texture a sprite shows, in fractions of the texture's size. */
export type TMapFrame = {
  /** Milliseconds from the animation's start. */
  at: number;
  x: number;
  y: number;
};

/** A value that changes over time: straight lines between its keys, repeating after `duration`. */
export type TMapTrack = {
  duration: number;
  /** At least one, in order of time. */
  keys: { at: number; value: number }[];
};

export type TMapPivotTrack = TMapTrack & {
  /** The point that stays in place, in the same space as the sprite's rect. */
  pivot: { x: number; y: number };
};

export type TMapMove = {
  duration: number;
  /** Offsets from the sprite's place, in layer pixels. Empty when it only sways. */
  keys: { at: number; x: number; y: number }[];
  /** Added to the keys: each swings by x and y to both sides once per `period`. */
  sways: { period: number; x: number; y: number }[];
};

/**
 * Repeats the sprite as particles. Times are milliseconds, speeds pixels per second. The names are
 * guesses from how the effects look.
 */
export type TMapEmitter = {
  interval: number;
  /** Pixels from one particle to the next behind something that flies, instead of the interval. */
  spacing?: number;
  count: number;
  life: number;
  extraLife: number;
  area: { left: number; right: number; top: number; bottom: number };
  velocity: [number, number];
  gravity: [number, number];
  angles: [number, number];
  /** Each is up to this share slower or faster. Measured on the shards of a nuke in the original. */
  speedSpread: number;
  fadeIn: number;
  fadeOut: number;
  start: number;
  /** 0 emits forever. */
  end: number;
  randomFrames: number;
};

export type TMapSprite = {
  name: string;
  texture: string;
  blendMode: TBlendMode;
  /** Before the transform, in layer pixels. */
  rect: { x: number; y: number; width: number; height: number };
  /** At least one. A sprite that stands still has exactly one. */
  frames: TMapFrame[];
  frameWidth: number;
  frameHeight: number;
  isFlippedX: boolean;
  isFlippedY: boolean;
  /** How long the frames take before they repeat; 0 for a single frame. */
  duration: number;
  /** Canvas order: a, b, c, d, tx, ty. */
  transform: [number, number, number, number, number, number];
  move?: TMapMove;
  /** Degrees. */
  turn?: TMapPivotTrack;
  /** Opacity, 0 to 1. */
  fade?: TMapTrack;
  scale?: TMapPivotTrack;
  /** Then the sprite itself is not shown, and each particle's tracks start when it is born. */
  emitter?: TMapEmitter;
  /** Of what a missile leaves behind: drawn over the missile and not under it. */
  isInFront?: boolean;
};

export type TMapLayer = {
  /** Larger is further away. Below 0 is in front of the characters. */
  depth: number;
  width: number;
  height: number;
  /** In drawing order. */
  sprites: TMapSprite[];
};

export type TMapSpawn = {
  x: number;
  y: number;
  /** 0 when any team may start here. */
  team: number;
};

export type TMapScene = {
  id: string;
  width: number;
  height: number;
  /** In drawing order, furthest first. */
  layers: TMapLayer[];
  spawns: TMapSpawn[];
};
