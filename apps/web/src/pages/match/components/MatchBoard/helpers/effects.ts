import type { TCrater } from '@taan/game';
import { Container, Graphics, Sprite, Text, type Texture } from 'pixi.js';

import { createSprites, type TPose } from '@/game/createSprites';
import type { TBoxArt, TSceneArt } from '@/pages/match/components/MatchBoard/helpers/loadArt';

export type TEffect = {
  root: Container;
  /** False once it is over. */
  update: (elapsed: number) => boolean;
};

/** As long as the last piece of a nuke flies; the converter counts on the same. */
const EXPLOSION_TIME = 3000;
const BLAST_TIME = 450;
const DAMAGE_TIME = 1200;
const DAMAGE_RISE = 50;

const createTimer = (duration: number, show: (progress: number) => void) => {
  let time = 0;
  return (elapsed: number) => {
    time += elapsed;
    show(Math.min(1, time / duration));
    return time < duration;
  };
};

/** One of the original's animations, once. `textures` replaces some of its own. */
export const createSceneEffect = (
  art: TSceneArt,
  duration: number,
  textures?: Map<string, Texture | undefined>,
): TEffect => {
  const { root, setTime } = createSprites(
    art.sprites,
    (name) => textures?.get(name) ?? art.textures.get(name),
    { isOnce: true },
  );
  return {
    root,
    update: createTimer(duration, (progress) => {
      setTime(progress * duration);
    }),
  };
};

export const createExplosion = (
  { x, y, radiusX: radius, scale = 1 }: TCrater,
  art: TSceneArt | undefined,
): TEffect => {
  if (art) {
    const effect = createSceneEffect(art, EXPLOSION_TIME);
    effect.root.position.set(x, y);
    effect.root.scale.set(scale);
    return effect;
  }
  const blast = new Graphics()
    .circle(0, 0, radius)
    .fill(0xfa8c16)
    .circle(0, 0, radius * 0.6)
    .fill(0xffe58f);
  blast.position.set(x, y);
  const update = createTimer(BLAST_TIME, (progress) => {
    blast.scale.set(0.4 + progress * 0.8);
    blast.alpha = 1 - progress;
  });
  return { root: blast, update };
};

const createNumber = (amount: number, digits: Texture[]) => {
  const root = new Container();
  let x = 0;
  for (const digit of String(amount)) {
    const sprite = root.addChild(new Sprite(digits[Number(digit)]));
    sprite.x = x;
    x += sprite.width;
  }
  return root;
};

export const createDamage = (x: number, y: number, amount: number, digits: Texture[]): TEffect => {
  const root = digits.length
    ? createNumber(amount, digits)
    : new Text({
        text: String(amount),
        style: { fontSize: 26, fontWeight: '900', fill: '#ff4d4f', stroke: { width: 5 } },
      });
  root.position.set(x, y);
  root.pivot.set(root.width / 2, root.height);
  const update = createTimer(DAMAGE_TIME, (progress) => {
    root.y = y - progress * DAMAGE_RISE;
    root.alpha = 1 - progress ** 3;
  });
  return { root, update };
};

/** From the middle of the original's screen, its size and how long it stays. */
const CAUGHT = { y: -262, size: 64, duration: 2800, fade: 150 };

/** What this player caught, at the top of the screen. */
export const createCaught = (icon: Texture): TEffect => {
  const { y, size, duration, fade } = CAUGHT;
  const root = new Container();
  const picture = new Sprite(icon);
  picture.anchor.set(0.5);
  picture.setSize(size);
  const frame = new Graphics()
    .roundRect(-size / 2, -size / 2, size, size, 8)
    .stroke({ color: 0xffffff, width: 1.5, alpha: 0.8 });
  root.addChild(picture, frame);
  root.y = y;
  const update = createTimer(duration, (progress) => {
    const time = progress * duration;
    root.alpha = Math.min(1, time / fade, (duration - time) / fade);
  });
  return { root, update };
};

/** What someone else found in a box, going up from it. */
export const createPickup = (x: number, y: number, icon: Texture): TEffect => {
  const root = new Sprite(icon);
  root.anchor.set(0.5);
  const update = createTimer(DAMAGE_TIME, (progress) => {
    root.position.set(x, y - progress * DAMAGE_RISE);
    root.alpha = 1 - progress ** 3;
  });
  return { root, update };
};

/** The longest that smoke stays after the missile that left it. */
const TRAIL_TIME = 1500;

/** The pixels that something moves in a time. */
const measureWay = (duration: number, poseAt: (time: number) => TPose | undefined): number => {
  const poses = Array.from({ length: 41 }, (_, step) => poseAt((duration * step) / 40));
  return poses.reduce((way, pose, index) => {
    const before = poses[index - 1];
    return pose && before ? way + Math.hypot(pose.x - before.x, pose.y - before.y) : way;
  }, 0);
};

/** What a missile leaves behind: each piece stays where it came out, turned as the missile was. */
export const createTrail = (
  art: TSceneArt,
  duration: number,
  poseAt: (time: number) => TPose | undefined,
): TEffect => {
  const way = measureWay(duration, poseAt);
  // shortcut: evenly in time, so a little closer where it is slow; by the way itself if that shows.
  const sprites = art.sprites.map((sprite) => {
    const { emitter } = sprite;
    if (!emitter?.spacing || way === 0) return sprite;
    const interval = (duration * emitter.spacing) / way;
    return { ...sprite, emitter: { ...emitter, interval } };
  });
  const { root, setTime } = createSprites(sprites, (name) => art.textures.get(name), {
    isOnce: true,
    poseAt: (time) => (time <= duration ? poseAt(time) : undefined),
  });
  return {
    root,
    update: createTimer(duration + TRAIL_TIME, (progress) => {
      setTime(progress * (duration + TRAIL_TIME));
    }),
  };
};

const BOX_START_TIME = 1000;
/** Measured in the original: the box is 40 pixels wide there, and 54 in its scene. */
const BOX_SCALE = 40 / 54;

/** A box that appears and then hangs in the air, until the scene removes it. */
export const createBox = ({ start, idle }: TBoxArt): TEffect => {
  const root = new Container();
  root.scale.set(BOX_SCALE);
  if (!idle) root.addChild(new Graphics().circle(0, 0, 27).fill('#ffd666'));
  const [starting, hanging] = [start, idle].map(
    (art) => art && createSprites(art.sprites, (name) => art.textures.get(name)),
  );
  if (starting) root.addChild(starting.root);
  if (hanging) root.addChild(hanging.root);
  let time = 0;
  return {
    root,
    update: (elapsed) => {
      time += elapsed;
      const isStarting = starting !== undefined && time < BOX_START_TIME;
      if (starting) starting.root.visible = isStarting;
      if (hanging) hanging.root.visible = !isStarting;
      if (isStarting) starting.setTime(time);
      else hanging?.setTime(time);
      return true;
    },
  };
};

const SPEECH_TIME = 3500;
const SPEECH_WIDTH = 100;

/** A bubble whose tail ends at the given place. */
export const createSpeech = (x: number, y: number, words: string): TEffect => {
  const text = new Text({
    text: words,
    style: { fontSize: 13, fill: '#222222', wordWrap: true, wordWrapWidth: SPEECH_WIDTH },
  });
  const width = text.width + 16;
  const height = text.height + 12;
  text.position.set(8 - width / 2, 6 - height - 8);
  const bubble = new Graphics()
    .roundRect(-width / 2, -height - 8, width, height, 8)
    .fill('#fffffff2')
    .stroke({ width: 2, color: '#4a5a8a' })
    .poly([-6, -8, 6, -8, 0, 0])
    .fill('#4a5a8a');
  const root = new Container();
  root.position.set(x, y);
  root.addChild(bubble, text);
  const update = createTimer(SPEECH_TIME, (progress) => {
    root.alpha = Math.min(1, (1 - progress) * 6);
  });
  return { root, update };
};

/** Drawn flying to the right; the scene turns it to where it goes, and removes it. */
export const createMissile = (art: TSceneArt | undefined): TEffect => {
  if (art) {
    const { root, setTime } = createSprites(art.sprites, (name) => art.textures.get(name));
    let time = 0;
    const update = (elapsed: number) => {
      time += elapsed;
      setTime(time);
      return true;
    };
    return { root, update };
  }
  const shell = new Graphics()
    .ellipse(0, 0, 12, 7)
    .fill(0x434343)
    .stroke({ width: 2, color: 0xffffff });
  return { root: shell, update: () => true };
};
