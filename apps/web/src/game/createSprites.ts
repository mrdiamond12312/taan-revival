import type { TMapEmitter, TMapSprite } from '@taan/game';
import { Container, Matrix, Rectangle, Sprite, Texture } from 'pixi.js';

import { listBirths, sampleParticles } from '@/game/sample-particles';
import { sampleTrack } from '@/game/sample-track';
import { getFrameIndex, getFrameRegions, listFrames } from '@/game/sprite-frame';

const getValue = ({ value }: { value: number }) => value;

const wrapAroundPivot = (child: Container, { x, y }: { x: number; y: number }) => {
  const container = new Container();
  container.pivot.set(x, y);
  container.position.set(x, y);
  container.addChild(child);
  return container;
};

const cutFrames = (mapSprite: TMapSprite, texture: Texture) => {
  const { regions, isRepeatedX, isRepeatedY } = getFrameRegions(mapSprite, texture);
  if (isRepeatedX) texture.source.style.addressModeU = 'repeat';
  if (isRepeatedY) texture.source.style.addressModeV = 'repeat';
  return regions.map(
    ({ x, y, width, height }) =>
      new Texture({ source: texture.source, frame: new Rectangle(x, y, width, height) }),
  );
};

/** One set for all copies: hundreds of particles show the same frames, shot after shot. */
const cuts = new WeakMap<TMapSprite, { texture: Texture; frames: Texture[] }>();
const getFrames = (mapSprite: TMapSprite, texture: Texture): Texture[] => {
  const known = cuts.get(mapSprite);
  // A scene may show another texture than its own, such as the icon of an item.
  if (known?.texture === texture) return known.frames;
  const frames = cutFrames(mapSprite, texture);
  cuts.set(mapSprite, { texture, frames });
  return frames;
};

/** Inside out: the sprite in its rect, scaled and turned around pivots, then placed and moved. */
const createSprite = (mapSprite: TMapSprite, texture: Texture) => {
  const { rect, transform, isFlippedX, isFlippedY, frames, duration } = mapSprite;
  const { move, turn, fade, scale } = mapSprite;
  const textures = getFrames(mapSprite, texture);
  const sprite = new Sprite(textures[0]);
  sprite.position.set(
    rect.x + (isFlippedX ? rect.width : 0),
    rect.y + (isFlippedY ? rect.height : 0),
  );
  sprite.scale.set(
    ((isFlippedX ? -1 : 1) * rect.width) / sprite.texture.width,
    ((isFlippedY ? -1 : 1) * rect.height) / sprite.texture.height,
  );
  sprite.blendMode = mapSprite.blendMode;

  // Only what moves gets a container of its own: each one costs time in every frame.
  const scaled = scale ? wrapAroundPivot(sprite, scale.pivot) : sprite;
  const turned = turn ? wrapAroundPivot(scaled, turn.pivot) : scaled;
  const node = new Container();
  node.setFromMatrix(new Matrix(...transform));
  node.addChild(turned);
  const [, , , , left, top] = transform;

  const setTime = (time: number) => {
    sprite.texture = textures[getFrameIndex(frames, duration, time)] ?? sprite.texture;
    if (fade) sprite.alpha = sampleTrack(fade.keys, fade.duration, time, getValue);
    if (scale) scaled.scale.set(sampleTrack(scale.keys, scale.duration, time, getValue));
    if (turn) turned.angle = sampleTrack(turn.keys, turn.duration, time, getValue);
    if (move) {
      let x = left + sampleTrack(move.keys, move.duration, time, (key) => key.x);
      let y = top + sampleTrack(move.keys, move.duration, time, (key) => key.y);
      for (const sway of move.sways) {
        const swing = Math.sin((2 * Math.PI * time) / sway.period);
        x += sway.x * swing;
        y += sway.y * swing;
      }
      node.position.set(x, y);
    }
  };
  setTime(0);
  const isAnimated =
    [mapSprite, move, turn, fade, scale].some((track) => track && track.duration > 0) ||
    Boolean(move?.sways.length);
  const setFrame = (frame: number) => {
    sprite.texture = textures[frame] ?? sprite.texture;
  };
  return { node, setTime: isAnimated ? setTime : undefined, setFrame };
};

/** Where something that moves is at a time; undefined when it is not there. */
export type TPose = {
  x: number;
  y: number;
  rotation: number;
  /** Upside down, for what flies to the left: it is drawn flying to the right. */
  isFlipped: boolean;
};

export const applyPose = (node: Container, { x, y, rotation, isFlipped }: TPose): void => {
  node.position.set(x, y);
  node.rotation = rotation;
  node.scale.y = isFlipped ? -1 : 1;
};

type TSpriteOptions = {
  /** Particles stay where the emitter was when they came out. */
  poseAt?: (time: number) => TPose | undefined;
  /** Particles do not start over, as they do on a map. */
  isOnce?: boolean;
  /** How long it moves: needed for particles that come out by the way and not by the time. */
  duration?: number;
};

const randomized = new WeakMap<TMapSprite, TMapSprite>();
/** The same object each time, so that its frames are cut only once. */
const withRandomFrames = (original: TMapSprite, { randomFrames }: TMapEmitter): TMapSprite => {
  const known = randomized.get(original);
  if (known) return known;
  const mapSprite = { ...original, frames: listFrames(original, randomFrames) };
  randomized.set(original, mapSprite);
  return mapSprite;
};

/** Repeats a sprite as particles, reusing the same few sprites. */
const createParticles = (
  original: TMapSprite,
  ownEmitter: TMapEmitter,
  texture: Texture,
  { poseAt, isOnce = false, duration = 0 }: TSpriteOptions,
) => {
  const { spacing } = ownEmitter;
  const births = spacing && poseAt ? listBirths(spacing, duration, poseAt) : undefined;
  // The shortest time between two, so that there is a place for all that live at once.
  const interval = births?.reduce(
    (least, bornAt, index) => Math.min(least, bornAt - (births[index - 1] ?? -Infinity)),
    Infinity,
  );
  const emitter = interval ? { ...ownEmitter, interval } : ownEmitter;
  const node = new Container();
  const isRandom = original.frames.length === 0;
  const mapSprite = isRandom ? withRandomFrames(original, emitter) : original;
  const { rect, transform } = mapSprite;
  const middle = new Matrix(...transform).apply({
    x: rect.x + rect.width / 2,
    y: rect.y + rect.height / 2,
  });
  const createSlot = () => {
    const particle = createSprite(mapSprite, texture);
    const place = new Container();
    place.pivot.copyFrom(middle);
    place.addChild(particle.node);
    const carrier = poseAt ? new Container() : place;
    if (poseAt) carrier.addChild(place);
    node.addChild(carrier);
    return { carrier, place, setTime: particle.setTime, setFrame: particle.setFrame };
  };
  // Made when first needed, so that a volley does not make thousands in one frame.
  const slots: (ReturnType<typeof createSlot> | undefined)[] = [];

  // Behind a missile, one that starts at 0 goes on, as the fire of the cannon's special shot does
  // in the original; those that burn once there start later, if only by 1.
  const isOver = isOnce && !(poseAt && emitter.start === 0);
  const setTime = (time: number) => {
    sampleParticles(emitter, time, isOver, births).forEach((particle, index) => {
      const pose = particle && poseAt?.(time - particle.age);
      if (!particle || (poseAt && !pose)) {
        const slot = slots[index];
        if (slot) slot.carrier.visible = false;
        return;
      }
      const slot = (slots[index] ??= createSlot());
      slot.carrier.visible = true;
      if (pose) applyPose(slot.carrier, pose);
      slot.place.position.set(middle.x + particle.x, middle.y + particle.y);
      slot.place.alpha = particle.alpha;
      slot.setTime?.(particle.age);
      if (isRandom) slot.setFrame(particle.frame);
    });
  };
  setTime(0);
  return { node, setTime };
};

/** Leaves out a sprite without a texture. Call `setTime` to animate the others. */
export const createSprites = (
  mapSprites: TMapSprite[],
  getTexture: (name: string) => Texture | undefined,
  options: TSpriteOptions = {},
) => {
  const root = new Container();
  const animations: ((time: number) => void)[] = [];
  for (const mapSprite of mapSprites) {
    const texture = getTexture(mapSprite.texture);
    if (!texture) continue;
    const { node, setTime } = mapSprite.emitter
      ? createParticles(mapSprite, mapSprite.emitter, texture, options)
      : createSprite(mapSprite, texture);
    if (setTime) animations.push(setTime);
    root.addChild(node);
  }
  return {
    root,
    setTime: (time: number) => {
      for (const animate of animations) animate(time);
    },
  };
};
