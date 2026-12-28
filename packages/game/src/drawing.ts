import type { TMapEmitter } from './map';

/*
 * How the original's pictures move: used by the converter to draw them into files, and by the
 * client to dress characters, whose clothes make too many combinations for files.
 */

type TKey = { time: number; values: number[] };

export type TTrack = {
  keys: TKey[];
  /** Holds its last value when it ends, instead of starting over. */
  once: boolean;
  duration: number;
  pivot: [number, number];
};

type TFrameTrack = TTrack & { columns: number; width: number; height: number };

export type TSceneNode = {
  texture: string | undefined;
  additive: boolean;
  /** In pixels: left, top, right, bottom. */
  rect: number[] | undefined;
  /** In parts of the texture: left, top, right, bottom. */
  uv: number[];
  depth: number;
  /** As in a canvas: a, b, c, d, x, y. */
  transform: number[];
  children: TSceneNode[];
  frames?: TFrameTrack;
  move?: TTrack;
  turn?: TTrack;
  alpha?: TTrack;
  scale?: TTrack;
  emitter?: TMapEmitter;
};

export type TPoseNode = { slot: number; bone: number; node: TSceneNode };
export type TBonePose = {
  x: number;
  y: number;
  move?: TTrack | undefined;
  turn?: TTrack | undefined;
};
/** How a piece of clothing moves a bone, on top of where the skeleton has it. */
export type TSway = TBonePose & { bone: number; pose: number };

/** As in a canvas: a, b, c, d, x, y. */
export type TMatrix = readonly [number, number, number, number, number, number];

/** One picture of a scene at one moment. */
export type TQuad = {
  texture: string;
  additive: boolean;
  depth: number;
  alpha: number;
  matrix: TMatrix;
  /** In pixels before the matrix: left, top, right, bottom. */
  rect: readonly number[];
  /** In parts of the texture: left, top, right, bottom. A side may be past the other one: mirrored. */
  uv: readonly number[];
};
type TShown = { node: TSceneNode; matrix: TMatrix; time: number; alpha: number; frame?: number };

const IDENTITY: TMatrix = [1, 0, 0, 1, 0, 0];

export const translation = (x: number, y: number): TMatrix => [1, 0, 0, 1, x, y];

/** Applies `inner` first, then `outer`. */
export const multiply = (outer: TMatrix, inner: TMatrix): TMatrix => {
  const [a, b, c, d, x, y] = outer;
  const [e, f, g, h, i, j] = inner;
  return [
    a * e + c * f,
    b * e + d * f,
    a * g + c * h,
    b * g + d * h,
    a * i + c * j + x,
    b * i + d * j + y,
  ];
};

const around = ([x, y]: readonly [number, number], matrix: TMatrix): TMatrix =>
  multiply(multiply(translation(x, y), matrix), translation(-x, -y));

const rotation = (degrees: number): TMatrix => {
  const radians = (degrees * Math.PI) / 180;
  const cos = Math.cos(radians);
  const sin = Math.sin(radians);
  return [cos, sin, -sin, cos, 0, 0];
};

/** The values of a track, blended between two keys, or of the last key passed when `stepped`. */
const sample = (track: TTrack | undefined, time: number, stepped = false): number[] | undefined => {
  if (!track) return undefined;
  const at = track.once || !track.duration ? time : time % track.duration;
  const next = track.keys.findIndex((key) => key.time > at);
  const before = track.keys.at(next < 0 ? -1 : Math.max(next - 1, 0));
  const after = track.keys[next];
  if (!before || !after || stepped || after.time === before.time) return before?.values;
  const part = Math.max(0, (at - before.time) / (after.time - before.time));
  return before.values.map((value, index) => value + ((after.values[index] ?? 0) - value) * part);
};

export const trackMatrix = (
  tracks: { move?: TTrack | undefined; turn?: TTrack | undefined; scale?: TTrack | undefined },
  time: number,
): TMatrix => {
  const [x = 0, y = 0] = sample(tracks.move, time) ?? [];
  const [turn = 0] = sample(tracks.turn, time) ?? [];
  const [scale = 1] = sample(tracks.scale, time) ?? [];
  const turned = multiply(translation(x, y), around(tracks.turn?.pivot ?? [0, 0], rotation(turn)));
  return multiply(turned, around(tracks.scale?.pivot ?? [0, 0], [scale, 0, 0, scale, 0, 0]));
};

/** Random numbers from a seed (mulberry32), so every run writes the same files. */
const createRandom = (seed: number) => {
  let state = seed;
  return (from: number, to: number): number => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), state | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return from + (((mixed ^ (mixed >>> 14)) >>> 0) / 2 ** 32) * (to - from);
  };
};

/*
 * shortcut: the emitter's fields are named from how the explosions look, not from the client's
 * code, so particles spread about right but not exactly as in the game.
 */
const emitParticles = (
  node: TSceneNode,
  emitter: TMapEmitter,
  matrix: TMatrix,
  time: number,
): TShown[] => {
  const random = createRandom(7);
  const quads: TShown[] = [];
  const end = Math.min(emitter.end || Infinity, time);
  for (let born = emitter.start; born <= end; born += Math.max(emitter.interval, 1)) {
    for (let count = 0; count < emitter.count; count++) {
      const life = emitter.life + random(0, emitter.extraLife);
      const { left, right } = emitter.area;
      // A spread on one side only is around the middle, as in `sampleParticles`.
      const x = random(-left, right) + (right === 0 ? left / 2 : 0);
      const y = random(-emitter.area.top, emitter.area.bottom);
      const turn = rotation(random(...emitter.angles));
      const speed = 1 + random(-emitter.speedSpread, emitter.speedSpread);
      const frame = Math.floor(random(0, emitter.randomFrames));
      const age = time - born;
      if (age >= life) continue;

      const seconds = age / 1000;
      const [vx, vy] = emitter.velocity;
      const [gx, gy] = emitter.gravity;
      const flownX = turn[0] * vx + turn[2] * vy;
      const flownY = turn[1] * vx + turn[3] * vy;
      const place = translation(
        x + flownX * speed * seconds + (gx * seconds ** 2) / 2,
        y + flownY * speed * seconds + (gy * seconds ** 2) / 2,
      );
      const fadeIn = emitter.fadeIn ? Math.min(1, age / emitter.fadeIn) : 1;
      const fadeOut = emitter.fadeOut ? Math.min(1, (life - age) / emitter.fadeOut) : 1;
      quads.push({
        node,
        matrix: multiply(matrix, place),
        time: age,
        alpha: fadeIn * fadeOut,
        ...(emitter.randomFrames > 0 && { frame }),
      });
    }
  }
  return quads;
};

const toQuad = ({ node, matrix, time, alpha, frame }: TShown): TQuad[] => {
  const opacity = alpha * (sample(node.alpha, time)?.[0] ?? 1);
  if (!node.texture || !node.rect || opacity <= 0) return [];
  // One frame as large as the texture is no strip: then the picture has a cut of its own.
  const frames =
    node.frames && node.frames.width * node.frames.height < 1 ? node.frames : undefined;
  const cell = frames && (frame ?? sample(frames, time, true)?.[0] ?? 0);
  const left = frames && ((cell ?? 0) % frames.columns) * frames.width;
  const top = frames && Math.floor((cell ?? 0) / frames.columns) * frames.height;
  return [
    {
      texture: node.texture,
      additive: node.additive,
      depth: node.depth,
      alpha: opacity,
      matrix: multiply(matrix, trackMatrix(node, time)),
      rect: node.rect,
      uv: frames
        ? [left ?? 0, top ?? 0, (left ?? 0) + frames.width, (top ?? 0) + frames.height]
        : node.uv,
    },
  ];
};

/** Everything a node and its children show at a time. A track moves its own node only. */
export const collectQuads = (
  node: TSceneNode,
  time: number,
  withParticles = true,
  parent: TMatrix = IDENTITY,
): TQuad[] => {
  const [a = 1, b = 0, c = 0, d = 1, x = 0, y = 0] = node.transform;
  const matrix = multiply(parent, [a, b, c, d, x, y]);
  const own = !node.emitter
    ? [{ node, matrix, time, alpha: 1 }]
    : withParticles
      ? emitParticles(node, node.emitter, matrix, time)
      : [];
  return [
    ...own.flatMap(toQuad),
    ...node.children.flatMap((child) => collectQuads(child, time, withParticles, matrix)),
  ];
};
