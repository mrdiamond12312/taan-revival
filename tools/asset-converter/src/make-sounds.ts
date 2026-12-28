import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

/*
 * The sounds of the weapons that the original does not have. They keep its order of things: a weapon
 * is raised first and fires after 0.7 s, more power hums before that, and what flies is soft. The
 * raising, the hum and the thuds are the original's own; wood, glass, static and bricks are made here.
 */
const RATE = 22050;
const HEADER = 44;
/** Seconds from raising the weapon to the shot, as `WINDUP` in the rules. */
const FIRED = 0.7;

/** Seconds that static swells before the signal is lost, as `SWISH_TIME` in the client. */
const SWISH = 0.11;

type TSound = Float64Array;
type TAt = (seconds: number) => number;

const silence = (seconds: number): TSound => new Float64Array(Math.round(seconds * RATE));
/** Adds a sound to another, from a moment on, as far as there is room. */
const add = (to: TSound, sound: TSound, at = 0, gain = 1): TSound => {
  const start = Math.round(at * RATE);
  const end = Math.min(sound.length, to.length - start);
  for (let index = 0; index < end; index++) {
    to[start + index] = (to[start + index] ?? 0) + (sound[index] ?? 0) * gain;
  }
  return to;
};
const shape = (sound: TSound, gainAt: TAt): TSound =>
  sound.map((value, index) => value * gainAt(index / RATE));
/** Up at once, then away: down to a third after `seconds`. */
const fade =
  (seconds: number, attack = 0.002): TAt =>
  (time) =>
    Math.min(1, time / attack) * Math.exp(-time / seconds);

/** The same each time, so that converting again changes nothing. */
const createRandom = (seed: number) => {
  let state = seed;
  return () => {
    state = (state * 16807) % 2147483647;
    return state / 2147483647;
  };
};
const noise = (seconds: number, seed: number): TSound => {
  const random = createRandom(seed);
  return silence(seconds).map(() => random() * 2 - 1);
};
/** Lets only what is around a pitch through, or all below it. */
const filter = (
  sound: TSound,
  pitchAt: TAt,
  width = 0.5,
  kind: 'band' | 'low' = 'band',
): TSound => {
  let [low, band] = [0, 0];
  return sound.map((value, index) => {
    const step = 2 * Math.sin((Math.PI * Math.min(RATE / 6.5, pitchAt(index / RATE))) / RATE);
    low += step * band;
    band += step * (value - low - width * band);
    return kind === 'band' ? band * width : low;
  });
};
const tone = (seconds: number, pitchAt: TAt): TSound => {
  let phase = 0;
  return silence(seconds).map((_, index) => {
    phase += (2 * Math.PI * pitchAt(index / RATE)) / RATE;
    return Math.sin(phase);
  });
};

/** What glass rings with. So short that it clinks: any longer and it is a bell. */
const GLASS = [
  [1850, 0.8, 0.022],
  [3170, 1, 0.018],
  [4930, 0.6, 0.012],
  [7100, 0.35, 0.008],
] as const;
/** Something hard is knocked: no pitch of its own, only bright or dull. */
const knock = (pitch: number, seconds: number, seed: number): TSound =>
  shape(
    filter(noise(seconds * 6, seed), () => pitch, 0.4),
    fade(seconds, 0.0005),
  );
/** Glass on something hard: `size` 2 is twice as large, so an octave lower and longer. */
const clink = (size: number, seed = 5): TSound => {
  const sound = silence(0.15 * size);
  for (const [pitch, gain, fades] of GLASS) {
    const ring = tone(0.15 * size, () => pitch / size);
    add(sound, shape(ring, fade(fades * size)), 0, gain);
  }
  return add(sound, knock(2600 / size, 0.004, seed), 0, 1.5);
};
/** A deep thud whose pitch falls. */
const thud = (from: number, to: number, seconds: number): TSound =>
  shape(
    tone(seconds * 4, (time) => to + (from - to) * Math.exp(-time / (seconds * 0.4))),
    fade(seconds, 0.004),
  );
/** Air, from one pitch to another. */
const whoosh = (seconds: number, from: number, to: number, seed: number, width = 0.6): TSound =>
  shape(
    filter(noise(seconds, seed), (time) => from * (to / from) ** (time / seconds), width),
    (time) => Math.sin(Math.PI * Math.min(1, time / seconds) ** 0.5) ** 2,
  );
/** Arms that pass by the ear so many times a second. */
const beat = (perSecondAt: TAt, sharpness = 2): TAt => {
  let phase = 0;
  let before = 0;
  return (time) => {
    phase += (time - before) * perSecondAt(time);
    before = time;
    return (0.5 + 0.5 * Math.cos(2 * Math.PI * phase)) ** sharpness;
  };
};
/** Many small hits, close together first or last. */
const scatter = (
  seconds: number,
  count: number,
  seed: number,
  make: (random: () => number) => TSound,
  /** Above 1 most come early. */
  early = 1.6,
): TSound => {
  const random = createRandom(seed);
  const sound = silence(seconds + 0.5);
  for (let index = 0; index < count; index++) {
    const at = random() ** early * seconds;
    add(sound, make(random), at, (0.4 + 0.6 * random()) * (1 - (0.7 * at) / seconds));
  }
  return sound;
};

/** One of the original's, already converted: 16 bits, both sides as one. */
const read = async (folder: string, name: string): Promise<TSound> => {
  const file = await readFile(join(folder, `${name}.wav`));
  const isKnown =
    file.toString('latin1', 36, 40) === 'data' &&
    file.readUInt32LE(24) === RATE &&
    file.readUInt16LE(22) === 2 &&
    file.readUInt16LE(34) === 16;
  if (!isKnown) throw new Error(`${name}.wav is not as expected`);
  const count = Math.floor(Math.min(file.length - HEADER, file.readUInt32LE(40)) / 4);
  return new Float64Array(count).map((_, index) => {
    const at = HEADER + index * 4;
    return (file.readInt16LE(at) + file.readInt16LE(at + 2)) / 65536;
  });
};
const cut = (sound: TSound, seconds: number): TSound =>
  shape(sound.slice(0, Math.round(seconds * RATE)), (time) => Math.min(1, (seconds - time) / 0.03));

/** The loudest tenth of a second of the original's: what fires and lands, and what flies. */
const LOUDNESS = { loud: 0.32, medium: 0.22, soft: 0.07 };
/** As loud as those, with peaks rounded off as the original's are, and silent at the end. */
const finish = (sound: TSound, loudness: number): TSound => {
  const span = Math.round(RATE / 10);
  let loudest = 0;
  for (let start = 0; start + span <= sound.length; start += span / 2) {
    const sum = sound.subarray(start, start + span).reduce((all, value) => all + value ** 2, 0);
    loudest = Math.max(loudest, Math.sqrt(sum / span));
  }
  const seconds = sound.length / RATE;
  return sound.map((value, index) => {
    const raised = (value * loudness) / Math.max(loudest, 1e-6);
    const rounded =
      Math.abs(raised) < 0.6
        ? raised
        : Math.sign(raised) * (0.6 + 0.38 * Math.tanh((Math.abs(raised) - 0.6) / 0.38));
    return rounded * Math.min(1, (seconds - index / RATE) / 0.05);
  });
};
const toWav = (sound: TSound): Buffer => {
  const file = Buffer.alloc(HEADER + sound.length * 2);
  file.write('RIFF', 0, 'latin1');
  file.writeUInt32LE(file.length - 8, 4);
  file.write('WAVEfmt ', 8, 'latin1');
  file.writeUInt32LE(16, 16);
  file.writeUInt16LE(1, 20);
  file.writeUInt16LE(1, 22);
  file.writeUInt32LE(RATE, 24);
  file.writeUInt32LE(RATE * 2, 28);
  file.writeUInt16LE(2, 32);
  file.writeUInt16LE(16, 34);
  file.write('data', 36, 'latin1');
  file.writeUInt32LE(sound.length * 2, 40);
  sound.forEach((value, index) => {
    file.writeInt16LE(Math.round(Math.max(-1, Math.min(1, value)) * 32767), HEADER + index * 2);
  });
  return file;
};

type TSet = Record<string, [sound: TSound, loudness: number]>;
type TRead = (name: string) => Promise<TSound>;

/** The raising of an original weapon, and what this one does when it is fired. */
const fire = async (read: TRead, raised: string, seconds: number, fired: TSound) => {
  const sound = silence(seconds);
  // As loud before the shot as in the original, whose shots `finish` leaves as they are.
  add(sound, cut(await read(raised), FIRED - 0.02), 0, 1.6);
  return add(sound, cut(fired, fired.length / RATE), FIRED);
};

/** Wood that spins: two arms, four turns a second. */
const makeBoomerang = async (read: TRead): Promise<TSet> => {
  const spin = (seconds: number, pitch: number, seed: number, perSecondAt: TAt = () => 8) =>
    shape(
      filter(noise(seconds, seed), () => pitch, 0.7),
      beat(perSecondAt),
    );
  const throwIt = (pitch: number, seed: number) => {
    const sound = silence(1.5);
    add(sound, whoosh(0.35, pitch * 0.7, pitch * 2, seed), 0, 1.6);
    return add(sound, shape(spin(1.5, pitch, seed + 1), fade(0.5, 0.05)), 0.08, 2.2);
  };
  const slowing = (time: number) =>
    (0.5 + 0.5 * Math.cos(2 * Math.PI * (18 * time - 13 * time ** 2))) ** 2;
  /** Like a thrown star: a blade that whirls fast and bright, closer and farther. */
  const fly = (size: number, seed: number) => {
    const seconds = 3.2;
    const turns = (time: number) => (15 + 5 * Math.exp(-time / 0.4)) / Math.sqrt(size);
    const air = filter(
      noise(seconds, seed),
      (time) => (3000 + 900 * Math.sin(time * 5)) / size,
      0.35,
    );
    const low = filter(noise(seconds, seed + 1), () => 850 / size, 0.6);
    const edge = filter(noise(seconds, seed + 2), () => 5400 / size, 0.2);
    const sound = silence(seconds);
    add(sound, shape(air, beat(turns, 3)), 0, 1.5);
    add(sound, shape(low, beat(turns, 2)), 0, 0.9);
    add(sound, shape(edge, beat(turns, 5)), 0, 0.9);
    return shape(sound, (time) => Math.min(1, time / 0.02) * (0.45 + 0.55 * Math.exp(-time / 0.7)));
  };
  /** The original's own thud, wood that splits, and the last of its turns. */
  const land = async (hits: string, size: number, seconds: number, seed: number) => {
    const sound = silence(seconds);
    add(sound, cut(await read(hits), seconds), 0, 1);
    const crack = (random: () => number) =>
      shape(
        filter(noise(0.06, seed), () => (700 + random() * 1500) / size, 0.35),
        fade(0.007 + random() * 0.012, 0.0005),
      );
    add(sound, scatter(0.4, 14, seed, crack, 2), 0, 1.6);
    const last = filter(noise(0.6, seed + 2), (time) => (2400 - 2200 * time) / size, 0.5);
    return add(
      sound,
      shape(last, (time) => slowing(time) * Math.exp(-time / 0.22)),
      0,
      0.9,
    );
  };
  /** Feathers that beat. */
  const flutter = (seconds: number, seed: number) =>
    shape(
      filter(noise(seconds, seed), () => 2300, 0.5),
      beat(() => 22, 1),
    );
  const specialFire = add(throwIt(650, 31), shape(flutter(1.2, 33), fade(0.45, 0.05)), 0.05, 1.4);
  const specialLanding = await land('paper-explosion', 0.9, 1.65, 41);
  add(specialLanding, shape(flutter(1.1, 43), fade(0.35, 0.03)), 0.04, 1.2);
  const ironThrow = add(throwIt(480, 21), whoosh(0.25, 1800, 4200, 22, 0.35), 0, 1.2);
  return {
    fire: [
      await fire(read, 'hammer-fire', 2.2, add(throwIt(620, 11), knock(620, 0.03, 12), 0, 1.6)),
      LOUDNESS.loud,
    ],
    fly: [fly(1, 13), LOUDNESS.soft * 1.5],
    explosion: [await land('hammer-explosion', 1, 1.35, 15), LOUDNESS.loud],
    'power-fire': [await fire(read, 'hammer-power-fire', 2.2, ironThrow), LOUDNESS.loud],
    'power-fly': [fly(1.35, 23), LOUDNESS.soft * 1.5],
    'power-explosion': [await land('hammer-power-explosion', 1.4, 2.1, 25), LOUDNESS.loud],
    'special-fire': [await fire(read, 'hammer-special-fire', 2.4, specialFire), LOUDNESS.loud],
    // Four of them fly at once.
    'special-fly': [
      add(fly(0.9, 35), shape(flutter(3.2, 37), fade(1.6, 0.3)), 0, 0.6),
      LOUDNESS.soft * 0.6,
    ],
    'special-explosion': [specialLanding, LOUDNESS.medium],
  };
};

/** Glass that bounces. */
const makeMarbles = async (read: TRead): Promise<TSet> => {
  /** Others in the bag knock against each other. */
  const rattle = (seed: number) => {
    const marble = (random: () => number) => knock(2400 + random() * 1800, 0.006, seed);
    return cut(scatter(0.45, 9, seed, marble, 1), 0.6);
  };
  const shoot = (size: number, seed: number) => {
    const sound = silence(1.5);
    add(sound, thud(420 / size, 110 / size, 0.07), 0, 1.5);
    add(sound, knock(1900 / size, 0.012, seed + 2), 0.01, 1.2);
    add(sound, whoosh(0.4, 500 / size, 1900 / size, seed), 0, 1.4);
    return sound;
  };
  const fly = (size: number, seed: number) =>
    shape(
      filter(noise(3.4, seed), () => 480 / size, 0.4),
      fade(2, 0.3),
    );
  const bounce = (size: number) =>
    add(add(silence(0.6), clink(size), 0, 0.8), thud(330 / size, 150 / size, 0.05), 0, 0.9);
  /** Breaks, and what it dug falls back. */
  const burst = async (boom: string, size: number, seed: number) => {
    const sound = silence(1.6 + size * 0.3);
    add(sound, await read(boom), 0, 2);
    add(sound, thud(190 / size, 42, 0.22 * size), 0, 0.5);
    const shard = (random: () => number) => clink(0.4 + random() * 0.9 * size, seed);
    return add(sound, scatter(0.7, 26, seed, shard, 2.4), 0, 0.3);
  };
  const shot = async (raised: string, size: number, seed: number) =>
    add(await fire(read, raised, 2.2, shoot(size, seed)), rattle(seed + 1), 0.05, 0.12);
  return {
    fire: [await shot('dynamite-fire', 1, 51), LOUDNESS.medium],
    fly: [fly(1, 53), LOUDNESS.soft],
    bounce: [bounce(1), LOUDNESS.medium],
    explosion: [await burst('dynamite-explosion', 1, 55), LOUDNESS.loud],
    'power-fire': [await shot('hammer-power-fire', 1.4, 61), LOUDNESS.loud],
    'power-fly': [fly(1.4, 63), LOUDNESS.soft],
    'power-bounce': [bounce(1.5), LOUDNESS.medium],
    'power-explosion': [await burst('dynamite-power-explosion', 1.4, 65), LOUDNESS.loud],
    'special-fire': [await shot('hammer-special-fire', 1.8, 71), LOUDNESS.loud],
    'special-fly': [fly(1.8, 73), LOUDNESS.soft],
    'special-bounce': [bounce(2), LOUDNESS.medium * 1.2],
    'special-explosion': [await burst('dynamite-special-explosion', 1.8, 75), LOUDNESS.loud],
  };
};

/** An old game console: only two levels, few steps of loudness, and a rate far too low. */
const crush = (sound: TSound): TSound =>
  sound.map((_, index) => Math.round((sound[index - (index % 3)] ?? 0) * 7) / 7);
/** Its buzzing tone. `duty` is how much of each wave is up: less is thinner. */
const buzz = (seconds: number, pitchAt: TAt, duty = 0.5): TSound => {
  let phase = 0;
  return silence(seconds).map((_, index) => {
    phase += pitchAt(index / RATE) / RATE;
    return phase % 1 < duty ? 0.6 : -0.6;
  });
};
/** Short tones after each other, each this long. */
const notes = (pitches: number[], seconds: number, duty = 0.5): TSound => {
  const sound = silence(pitches.length * seconds + 0.02);
  for (const [index, pitch] of pitches.entries()) {
    const tone = shape(
      buzz(seconds, () => pitch, duty),
      (time) => 1 - (0.6 * time) / seconds,
    );
    add(sound, tone, index * seconds);
  }
  return sound;
};

/** A gun out of an old console: all of it beeps. The user's wish. */
const makeTetrisGun = async (read: TRead): Promise<TSet> => {
  /** One jump down through all pitches. */
  const shoot = (size: number, seed: number) => {
    const sweep = buzz(0.26, (time) => (1100 * Math.exp(-time * 9) + 110) / size, 0.25);
    const sound = add(silence(0.4), shape(sweep, fade(0.1)), 0, 1);
    return crush(add(sound, shape(noise(0.08, seed), fade(0.02)), 0, 0.6));
  };
  /** The saucer hums in two pitches in turn, and misses more of them the farther it is. */
  const run = (size: number, seed: number) => {
    const random = createRandom(seed);
    const sound = silence(2.8);
    for (let index = 0; index < 22; index++) {
      if (random() < (index / 22) ** 2 * 0.6) continue;
      const pitch = (index % 2 ? 392 : 523) / size;
      add(
        sound,
        shape(
          buzz(0.06, () => pitch, 0.25),
          fade(0.05),
        ),
        index * 0.125,
      );
    }
    return crush(sound);
  };
  /**
   * Static for `SWISH`, which the client starts that much early, then three tones down: disconnected.
   * Then so many bricks fall in steps, one after the other.
   */
  const disconnect = (size: number, falls: number[]) => {
    const sound = silence(1.7);
    add(
      sound,
      shape(crush(noise(SWISH, 81)), (time) => time / SWISH),
      0,
      0.5,
    );
    add(
      sound,
      notes(
        [784, 587, 392].map((pitch) => pitch / size),
        0.085,
      ),
      SWISH,
      1,
    );
    for (const [index, at] of falls.entries()) {
      const steps = Array.from({ length: 14 }, (_, step) => (1175 * 0.89 ** step) / size);
      const fall = notes(steps, 0.05, 0.25);
      add(
        sound,
        shape(fall, (time) => 1 - time),
        SWISH + at + 0.03,
        0.55 / (1 + index * 0.25),
      );
    }
    return crush(sound);
  };
  /**
   * The brick locks with a clack, and its line is cleared: a run of tones up, this many times. Our own
   * tones in the way of such games. The original's hit below gives it weight.
   */
  const land = async (hits: string, size: number, runs: number, seed: number) => {
    const seconds = 0.75 + runs * 0.22;
    const sound = add(silence(seconds), cut(await read(hits), seconds), 0, 0.4);
    const clack = add(
      shape(
        buzz(0.16, (time) => (190 * Math.exp(-time * 14) + 55) / size),
        fade(0.05),
      ),
      shape(noise(0.05, seed), fade(0.012)),
    );
    add(sound, crush(clack), 0, 1.5);
    for (let index = 0; index < runs; index++) {
      const up = [523, 659, 784, 1047, 1319].map((pitch) => (pitch * 1.26 ** index) / size ** 0.5);
      add(sound, crush(notes(up, 0.036, 0.25)), 0.11 + index * 0.2, 0.75);
    }
    return sound;
  };
  return {
    fire: [await fire(read, 'gun-fire', 2, shoot(1, 91)), LOUDNESS.loud],
    fly: [run(1, 93), LOUDNESS.soft],
    snap: [disconnect(1, [0.25]), LOUDNESS.medium],
    explosion: [await land('flyingdagger-explosion', 1, 1, 95), LOUDNESS.loud],
    'power-fire': [await fire(read, 'gun-power-fire', 2.1, shoot(1.6, 101)), LOUDNESS.loud],
    'power-fly': [run(1.5, 103), LOUDNESS.soft],
    'power-snap': [disconnect(1.3, [0.25]), LOUDNESS.medium],
    'power-explosion': [await land('flyingdagger-power-explosion', 1.4, 3, 105), LOUDNESS.loud],
    'special-fire': [
      await fire(read, 'gun-special-fire', 2.1, add(shoot(1.2, 111), shoot(0.9, 113), 0.07, 0.7)),
      LOUDNESS.loud,
    ],
    'special-fly': [run(1.2, 115), LOUDNESS.soft],
    // As the four of the special shot are let go in `weapons.ts`.
    'special-snap': [disconnect(1, [0.25, 0.4, 0.55, 0.7]), LOUDNESS.medium],
    'special-explosion': [
      await land('flyingdagger-special-explosion', 0.9, 1, 117),
      LOUDNESS.medium,
    ],
  };
};

/** After the original's. Returns the names of all it wrote into the folder. */
export const makeSounds = async (folder: string): Promise<string[]> => {
  const readFrom: TRead = (name) => read(folder, name);
  const names: string[] = [];
  for (const [weapon, make] of Object.entries({
    boomerang: makeBoomerang,
    marbles: makeMarbles,
    gravitydagger: makeTetrisGun,
  })) {
    for (const [name, [sound, loudness]] of Object.entries(await make(readFrom))) {
      await writeFile(join(folder, `${weapon}-${name}.wav`), toWav(finish(sound, loudness)));
      names.push(`${weapon}-${name}`);
    }
  }
  return names;
};
