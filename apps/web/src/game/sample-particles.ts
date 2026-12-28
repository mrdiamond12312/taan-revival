import type { TMapEmitter } from '@taan/game';

export type TParticle = {
  age: number;
  /** From where the sprite is, in pixels. */
  x: number;
  y: number;
  alpha: number;
  /** Which picture of the texture it keeps, when the emitter picks at random. */
  frame: number;
};

/** From 0 to 1, always the same for the same particle and use. */
const getRandom = (birth: number, use: number) => {
  const value = Math.sin(birth * 12.9898 + use * 78.233) * 43758.5453;
  return value - Math.floor(value);
};

const getInterval = ({ interval }: TMapEmitter) => Math.max(1, interval);

/** How many bursts can be alive at once. */
const getBurstLimit = (emitter: TMapEmitter, isOnce: boolean) => {
  const { life, extraLife, start, end } = emitter;
  const span = isOnce && end > 0 ? Math.min(life + extraLife, end - start) : life + extraLife;
  return Math.floor(span / getInterval(emitter)) + 1;
};

/** How many particles can be alive at once. */
export const getParticleLimit = (emitter: TMapEmitter, isOnce = false) =>
  getBurstLimit(emitter, isOnce) * emitter.count;

/**
 * A spread on one side only is around the middle, as the glow of a charge is in videos.
 * shortcut: the two numbers may be a width and a height; check that if more effects look off.
 */
const getShift = ({ area }: TMapEmitter): number => (area.right === 0 ? area.left / 2 : 0);

/**
 * The particles at a time, each at a place in the list that stays its own while it lives.
 * An emitter with an end starts over once it gets there, unless it runs only once.
 */
export const sampleParticles = (
  emitter: TMapEmitter,
  time: number,
  isOnce = false,
): (TParticle | undefined)[] => {
  const interval = getInterval(emitter);
  const { count, area, start, end } = emitter;
  const limit = getParticleLimit(emitter, isOnce);
  const particles = Array.from<TParticle | undefined>({ length: limit });
  const newest = Math.floor(time / interval);
  const oldest = newest - getBurstLimit(emitter, false) + 1;

  for (let birth = Math.max(0, oldest); birth <= newest; birth++) {
    const bornAt = birth * interval;
    if (isOnce && end > 0 && bornAt >= end) break;
    if ((end > 0 ? bornAt % end : bornAt) < start) continue;
    for (let twin = 0; twin < count; twin++) {
      const index = birth * count + twin;
      const pick = (use: number, from: number, to: number) =>
        from + getRandom(index, use) * (to - from);
      const age = time - bornAt;
      const life = emitter.life + pick(0, 0, emitter.extraLife);
      if (age >= life) continue;

      const seconds = age / 1000;
      const angle = (pick(1, ...emitter.angles) * Math.PI) / 180;
      const [vx, vy] = emitter.velocity;
      const [gx, gy] = emitter.gravity;
      const speed = 1 + pick(4, -emitter.speedSpread, emitter.speedSpread);
      const speedX = speed * (vx * Math.cos(angle) - vy * Math.sin(angle));
      const speedY = speed * (vx * Math.sin(angle) + vy * Math.cos(angle));
      const fadeIn = emitter.fadeIn > 0 ? Math.min(1, age / emitter.fadeIn) : 1;
      const fadeOut = emitter.fadeOut > 0 ? Math.min(1, (life - age) / emitter.fadeOut) : 1;
      particles[index % limit] = {
        age,
        x:
          pick(2, -area.left, area.right) +
          getShift(emitter) +
          speedX * seconds +
          (gx * seconds ** 2) / 2,
        y: pick(3, -area.top, area.bottom) + speedY * seconds + (gy * seconds ** 2) / 2,
        alpha: fadeIn * fadeOut,
        frame: Math.floor(pick(5, 0, emitter.randomFrames)),
      };
    }
  }
  return particles;
};
