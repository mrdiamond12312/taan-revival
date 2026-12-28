import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { isInCrater, type TCrater, type TMapSprite, WEAPONS } from '@taan/game';
import sharp, { type OverlayOptions } from 'sharp';

/*
 * For weapons that the original does not have. Its own are small paintings: a thin, uneven edge, muted
 * colors, soft shades with a grain in them, and never large and crisp. So are these, and all that the
 * original does have, such as explosions, holes and rings of runes, is taken from there.
 */
export const EDGE = '#17100c';
const CLEAR = { r: 0, g: 0, b: 0, alpha: 0 };
/** Large, to be made smaller. */
const DRAWN_SIZE = 560;
/** A square of 100 with room for what glows. */
const BOX = '-10 -10 120 120';

/** Makes a flat drawing look painted: edges that waver, and a grain. */
const BRUSH = `<filter id="brush" x="-10%" y="-10%" width="120%" height="120%" color-interpolation-filters="sRGB">
  <feTurbulence type="fractalNoise" baseFrequency="0.05" numOctaves="2" seed="4" result="waves"/>
  <feDisplacementMap in="SourceGraphic" in2="waves" scale="3.2" xChannelSelector="R" yChannelSelector="G" result="drawn"/>
  <feTurbulence type="fractalNoise" baseFrequency="0.32" numOctaves="3" seed="9"/>
  <feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0.9 0 0 0 -0.4" result="dirt"/>
  <feComposite in="dirt" in2="drawn" operator="in" result="grain"/>
  <feMerge><feMergeNode in="drawn"/><feMergeNode in="grain"/></feMerge>
</filter>
<filter id="soft" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="3.5"/></filter>
<filter id="glow" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="5"/></filter>`;

export type TPlace = { left: number; top: number; size: number; turn?: number };
/** `light` lies behind the drawing and is not painted, as light has no edges. `clean` has no grain on it. */
export type TDrawing = { body: string; light?: string; clean?: string };

export const paint = (
  { body, light = '', clean = '' }: TDrawing,
  size: number,
  turn = 0,
): Promise<Buffer> =>
  sharp(
    Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${DRAWN_SIZE}" height="${DRAWN_SIZE}" viewBox="${BOX}"><defs>${BRUSH}</defs><g transform="rotate(${turn} 50 50)"><g filter="url(#glow)">${light}</g>${clean}<g filter="url(#brush)">${body}</g></g></svg>`,
    ),
  )
    .resize(size, size)
    .png()
    .toBuffer();

/** From light to dark. */
export type TColors = [light: string, middle: string, dark: string];
export const paintAt = async (
  drawing: TDrawing,
  left: number,
  top: number,
  size: number,
  turn = 0,
) => ({
  input: await paint(drawing, size, turn),
  left,
  top,
});
export const compose = (
  width: number,
  height: number,
  layers: { input: Buffer; left: number; top: number }[],
) =>
  sharp({ create: { width, height, channels: 4, background: CLEAR } })
    .composite(layers)
    .png()
    .toBuffer();

export const svg = (width: number, height: number, content: string): OverlayOptions => ({
  input: Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">${content}</svg>`,
  ),
});

export const write = (path: string, width: number, height: number, layers: OverlayOptions[]) =>
  sharp({ create: { width, height, channels: 4, background: CLEAR } })
    .composite(layers)
    .webp({ quality: 92 })
    .toFile(path);

export type TPixels = { data: Buffer; width: number; height: number };
export const readPixels = async (picture: Buffer | string): Promise<TPixels> => {
  const { data, info } = await sharp(picture)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height };
};
export const toPicture = ({ data, width, height }: TPixels): Promise<Buffer> =>
  sharp(data, { raw: { width, height, channels: 4 } })
    .png()
    .toBuffer();

type TColor = [red: number, green: number, blue: number, alpha: number];
/** Another picture with each pixel changed. */
export const recolor = async (
  picture: Buffer | string,
  change: (color: TColor, x: number, y: number) => TColor,
): Promise<Buffer> => {
  const pixels = await readPixels(picture);
  const { data, width } = pixels;
  for (let at = 0; at < data.length; at += 4) {
    const color = [0, 1, 2, 3].map((channel) => data.readUInt8(at + channel)) as TColor;
    const place = at / 4;
    change(color, place % width, Math.floor(place / width)).forEach((value, channel) => {
      data.writeUInt8(Math.max(0, Math.min(255, Math.round(value))), at + channel);
    });
  }
  return toPicture(pixels);
};
const getLightness = ([red, green, blue]: TColor) => (red * 0.3 + green * 0.59 + blue * 0.11) / 255;

/** Made of squares this many pixels wide, in few colors and with hard edges, like on an old screen. */
export const pixelate = async (image: Buffer, grain: number): Promise<Buffer> => {
  const { width, height } = await sharp(image).metadata();
  const small = await sharp(image)
    .resize(Math.round(width / grain), Math.round(height / grain), {
      fit: 'fill',
      kernel: 'mitchell',
    })
    .png()
    .toBuffer();
  const step = (value: number) => Math.round(value / 32) * 32;
  const flat = await recolor(small, ([red, green, blue, alpha]) => [
    step(red),
    step(green),
    step(blue),
    alpha > 110 ? 255 : 0,
  ]);
  return sharp(flat).resize(width, height, { fit: 'fill', kernel: 'nearest' }).png().toBuffer();
};

/** The same light and dark in another color. */
export const tint = (picture: Buffer | string, [red, green, blue]: [number, number, number]) =>
  recolor(picture, (color) => {
    const light = getLightness(color);
    // Dark becomes the color, and light turns white.
    const mix = (channel: number) =>
      channel * Math.min(1, light * 1.7) + 255 * Math.max(0, light - 0.59) * 1.4;
    return [mix(red), mix(green), mix(blue), color[3]];
  });

/** The pale line around the icons and buttons of the original. */
export const outline = async (picture: Buffer, width: number, opacity: number): Promise<Buffer> => {
  const blurred = await sharp(picture).ensureAlpha().blur(width).png().toBuffer();
  const pale = await recolor(blurred, ([, , , alpha]) => [
    255,
    250,
    240,
    Math.min(255, alpha * 3) * opacity,
  ]);
  return sharp(pale)
    .composite([{ input: picture }])
    .png()
    .toBuffer();
};

export const writeName = async (folder: string, label: string, smallSize: number) => {
  const text = (x: number, y: number, size: number, color: string, rest = '') =>
    `<text x="${x}" y="${y}" font-family="Arial" font-weight="bold" font-size="${size}" fill="${color}" stroke="#fff6e0" stroke-width="3" stroke-linejoin="round" paint-order="stroke" ${rest}>${label}</text>`;
  const name = text(5, 17, 15, '#5a3416');
  await write(join(folder, 'name.webp'), 183, 24, [svg(183, 24, name)]);
  const small = text(41.5, 12, smallSize, '#7d5f3a', 'text-anchor="middle"');
  await write(join(folder, 'name-small.webp'), 83, 16, [svg(83, 16, small)]);
};

const BUTTON = { width: 52, height: 51, rows: 5, inside: 19.5 };
/** How much of the drawing one sees in each: at rest, three of the light on it, disabled. */
const BUTTON_OPACITY = [0.75, 0.6, 1, 1, 0.6];
/** The original's button of the same folder with another picture on it. */
export const drawButton = async (path: string, drawing: TDrawing, turn = 0): Promise<void> => {
  const { data, width, height } = await readPixels(path);
  const read = (x: number, y: number): TColor => {
    const at = (Math.round(y) * width + Math.round(x)) * 4;
    return [0, 1, 2, 3].map((channel) => data.readUInt8(at + channel)) as TColor;
  };
  const picture = await toPicture({ data, width, height });
  const middle = { x: 26, y: 25 };
  // Its glass goes on inside as it is above and below the old picture.
  const empty = await recolor(picture, (color, x, y) => {
    const row = Math.floor(y / BUTTON.height);
    const [across, down] = [x - middle.x, (y % BUTTON.height) - middle.y];
    if (row >= BUTTON.rows || Math.hypot(across, down) > BUTTON.inside) return color;
    const top = read(middle.x + 6, row * BUTTON.height + 5);
    const bottom = read(middle.x - 4, row * BUTTON.height + 46);
    const share = (down + BUTTON.inside) / (2 * BUTTON.inside);
    return top.map(
      (value, channel) => value * (1 - share) + (bottom[channel] ?? 0) * share,
    ) as TColor;
  });
  const drawn = await outline(await paint(drawing, 40, turn), 1.2, 0.9);
  const layers = await Promise.all(
    BUTTON_OPACITY.map(async (opacity, row) => ({
      input: await recolor(drawn, (color) => {
        const grey = getLightness(color) * 255;
        const [red, green, blue, alpha] = row === 4 ? [grey, grey, grey, color[3]] : color;
        return [red, green, blue, alpha * opacity];
      }),
      left: 6,
      top: row * BUTTON.height + 5,
    })),
  );
  await write(path, width, height, [{ input: empty, left: 0, top: 0 }, ...layers]);
};

/** Whose rings of runes are seen best, each in another part. */
const SEALS = ['bee', 'fish', 'gun', 'flyingdagger', 'paper', 'cannon', 'dynamite', 'hammer'];
/** What is between these is the ring, as shares of the picture from its middle. */
const RING = { from: 0.29, to: 0.385 };
const SECTORS = 36;
/** How much more of a ring may be hidden before the next part is taken from another. */
const KEEPING = 0.04;
const getSector = (x: number, y: number) =>
  Math.min(SECTORS - 1, Math.floor(((Math.atan2(y, x) + Math.PI) / (2 * Math.PI)) * SECTORS));

/** For each part of the ring, the seal in which the least of it is behind the demon. */
const chooseRings = (seals: TPixels[], size: number): TPixels[] => {
  const covers = seals.map(({ data }) => {
    const sums = Array.from({ length: SECTORS }, () => ({ light: 0, count: 0 }));
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const [across, down] = [x - size / 2, y - size / 2];
        const radius = Math.hypot(across, down) / size;
        const sum = sums[getSector(across, down)];
        // Just inside the ring and just outside it there is nothing but the demon.
        const isBeside = (radius > 0.27 && radius < RING.from) || (radius > 0.39 && radius < 0.42);
        if (!sum || !isBeside) continue;
        sum.light += data.readUInt8((y * size + x) * 4 + 3) / 255;
        sum.count++;
      }
    }
    return sums.map(({ light, count }) => light / Math.max(1, count));
  });
  let kept = 0;
  return Array.from({ length: SECTORS }, (_, sector) => {
    const read = (index: number) => covers[index]?.[sector] ?? 1;
    const best =
      seals.map((_seal, index) => index).sort((one, other) => read(one) - read(other))[0] ?? 0;
    if (read(kept) > read(best) + KEEPING) kept = best;
    const seal = seals[kept];
    if (!seal) throw new Error('No seals');
    return seal;
  });
};

export const drawSeals = async (
  weapons: string,
  folder: string,
  owner: string,
  /** From `draw-emblems.ts`. */
  emblem: string,
): Promise<void> => {
  for (const [end, size] of [
    ['', 512],
    ['_edit', 256],
  ] as const) {
    const seals = await Promise.all(
      SEALS.map((id) =>
        readPixels(join(weapons, id, `backdrop/backpannel_effect_${id}${end}.webp`)),
      ),
    );
    const rings = chooseRings(seals, size);
    const picture = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 512 512">${emblem}</svg>`;
    const drawn = await readPixels(Buffer.from(picture));
    const sealed = await recolor(await toPicture(drawn), (_, x, y) => {
      const at = (y * size + x) * 4;
      const cover = drawn.data.readUInt8(at + 3) / 255;
      const [across, down] = [x - size / 2, y - size / 2];
      const radius = Math.hypot(across, down) / size;
      const isRing = radius > RING.from && radius < RING.to;
      const ring = isRing ? (rings[getSector(across, down)]?.data.readUInt8(at + 3) ?? 0) : 0;
      const light = drawn.data.readUInt8(at) / 255;
      // The faint light between the lines is in thin rows, as the original's.
      const row = light < 0.6 && y % 3 === 0 ? 0.7 : 1;
      const share = y / size;
      return [
        255,
        248 - share * 24,
        170 - share * 80,
        ring * (1 - cover) + 255 * cover * light * row * 0.95,
      ];
    });
    const halo = await sharp(sealed)
      .blur(size / 85)
      .png()
      .toBuffer();
    const glowing = await sharp(halo)
      .composite([{ input: sealed }])
      .png()
      .toBuffer();
    const target = join(folder, `backdrop/backpannel_effect_${owner}${end}.webp`);
    // The smaller one is out of focus.
    await (end ? sharp(glowing).blur(2.5) : sharp(glowing)).webp({ quality: 92 }).toFile(target);
  }
};

/** As wide as the original's: the burnt edge on the left, and the inside of the hole to its right. */
const HOLE = 256;
/** Pixels that the light around a hole reaches, and how thick its edge is. */
const HALO = 17;
const RIM = 3;
/** Cracks: where they start, in radians, how they bend, and how far they get. */
const CRACKS = Array.from({ length: 22 }, (_, index) => ({
  angle: ((index + 0.45 * Math.sin(index * 5.3)) / 22) * 2 * Math.PI - Math.PI,
  bend: Math.sin(index * 3.7) * 0.012,
  length: 7 + 9 * Math.abs(Math.sin(index * 2.1)),
}));
/** The burnt edge of a hole of this shape, with uneven light around it like the original's. */
const drawHole = async (
  path: string,
  size: Omit<TCrater, 'x' | 'y' | 'art'>,
  [red, green, blue]: readonly [number, number, number],
): Promise<void> => {
  const middle = HOLE / 2;
  const crater: TCrater = { ...size, art: '', x: middle, y: middle, lift: 0 };
  const data = Buffer.alloc(HOLE * 2 * HOLE * 4);
  const paintPixel = (x: number, y: number, color: TColor) => {
    color.forEach((value, channel) => {
      data.writeUInt8(Math.round(value), (y * HOLE * 2 + x) * 4 + channel);
    });
  };
  for (let y = 0; y < HOLE; y++) {
    for (let x = 0; x < HOLE; x++) {
      if (isInCrater(crater, x, y)) {
        paintPixel(x + HOLE, y, [0, 0, 0, 255]);
        continue;
      }
      let distance = 1;
      while (distance <= HALO && !isInCrater(crater, x, y, distance)) distance++;
      if (distance > HALO) continue;
      const angle = Math.atan2(y - middle, x - middle);
      const radius = Math.hypot(x - middle, y - middle);
      const crack = Math.max(
        ...CRACKS.filter(({ length }) => distance < length).map(({ angle: at, bend, length }) => {
          const aside = Math.abs(angle - at - bend * distance) * radius;
          return Math.max(0, 1.5 - aside) * (1 - distance / length);
        }),
        0,
      );
      const strength = (1 - distance / HALO) * (0.7 + 0.3 * Math.sin(angle * 17 + distance / 3));
      const dark = distance < RIM ? 1 : Math.max(distance === RIM ? 0.5 : 0, Math.min(0.85, crack));
      const mix = (light: number, shade: number) => light * (1 - dark) + shade * dark;
      paintPixel(x, y, [mix(red, 20), mix(green, 14), mix(blue, 12), mix(130 * strength, 245)]);
    }
  }
  await sharp(data, { raw: { width: HOLE * 2, height: HOLE, channels: 4 } })
    .webp({ lossless: true })
    .toFile(path);
};

/** The holes of all shots of a weapon, whose shapes are in `weapons.ts`, with light of this color around them. */
export const drawHoles = async (
  weapons: string,
  id: string,
  color: readonly [number, number, number],
): Promise<void> => {
  const weapon = WEAPONS.find((one) => one.id === id);
  if (!weapon) throw new Error(`No weapon ${id}`);
  await drawHole(join(weapons, id, 'shot/hole.webp'), weapon.crater, color);
  await drawHole(join(weapons, id, 'shot/hole-special.webp'), weapon.specialCrater, color);
  await drawHole(join(weapons, `${id}-power`, 'shot/hole.webp'), weapon.powerCrater, color);
};

/** The hexagon of the window, measured: its middle in the picture, and the pixels between two rings. */
const HEXAGON = { x: 43.5, y: 53.5, ring: 10 };
/** From 0 to 5: defense, short range, moving, special shot, angle, long range. */
export const drawRating = async (path: string, ratings: number[]): Promise<void> => {
  const points = ratings.map((rating, index) => {
    const turn = (index * Math.PI) / 3;
    const x = HEXAGON.x + Math.sin(turn) * rating * HEXAGON.ring;
    const y = HEXAGON.y - Math.cos(turn) * rating * HEXAGON.ring;
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  const shape = `<polygon points="${points.join(' ')}" fill="rgb(29,89,0)" fill-opacity="0.35"/>`;
  await write(path, 128, 128, [svg(128, 128, shape)]);
};

type TKeys = [at: number, value: number][];
/** Longer than any of it is seen. */
const SCENE_TIME = 3000;
const MIDDLE = { x: 0, y: 0 };
const track = (keys: TKeys) => ({
  duration: SCENE_TIME,
  keys: [...keys, [SCENE_TIME, keys.at(-1)?.[1] ?? 0]].map(([at = 0, value = 0]) => ({
    at,
    value,
  })),
});
export const sprite = (
  texture: string,
  size: number,
  tracks: { fade?: TKeys; scale?: TKeys; turn?: TKeys } = {},
  rest: Partial<TMapSprite> = {},
): TMapSprite => ({
  name: texture,
  texture,
  blendMode: 'normal',
  rect: { x: -size / 2, y: -size / 2, width: size, height: size },
  frames: [{ at: 0, x: 0, y: 0 }],
  frameWidth: 1,
  frameHeight: 1,
  isFlippedX: false,
  isFlippedY: false,
  duration: 0,
  transform: [1, 0, 0, 1, 0, 0],
  ...(tracks.fade && { fade: track(tracks.fade) }),
  ...(tracks.scale && { scale: { ...track(tracks.scale), pivot: MIDDLE } }),
  ...(tracks.turn && { turn: { ...track(tracks.turn), pivot: MIDDLE } }),
  ...rest,
});

type TEmitter = NonNullable<TMapSprite['emitter']>;
export const emit = (rest: Partial<TEmitter>): TEmitter => ({
  interval: 50,
  count: 1,
  life: 500,
  extraLife: 0,
  area: { left: 0, right: 0, top: 0, bottom: 0 },
  velocity: [0, 0],
  gravity: [0, 0],
  angles: [-180, 180],
  speedSpread: 0,
  fadeIn: 0,
  fadeOut: 300,
  start: 0,
  end: 0,
  randomFrames: 0,
  ...rest,
});

/** Milliseconds for a full turn. The original's daggers take 400 and more: the user wants it faster. */
const SPIN_TIME = 250;
/** Clockwise for ever. */
export const spinAround = (pivot: { x: number; y: number }, duration = SPIN_TIME) => ({
  duration,
  keys: [
    { at: 0, value: 0 },
    { at: duration, value: 360 },
  ],
  pivot,
});

/** How much sharper than on the screen the original's missiles are. */
const SHARPNESS = 1.4;
/** A picture of something that flies, itself, and faint copies of it behind, as the original's daggers have. */
export const drawFlyer = async (
  folder: string,
  texture: string,
  drawing: TDrawing,
  size: number,
  /** Milliseconds for a turn; without it, it points where it flies. */
  spin?: number,
): Promise<{ missile: TMapSprite; copies: TMapSprite }> => {
  const pixels = Math.round(size * SHARPNESS);
  await write(join(folder, `${texture}.webp`), pixels, pixels, [
    { input: await paint(drawing, pixels), left: 0, top: 0 },
  ]);
  const turn = spin === undefined ? {} : { turn: spinAround(MIDDLE, spin) };
  const missile = sprite(texture, size, {}, turn);
  const copies = sprite(
    texture,
    size,
    {
      fade: [
        [0, 0.35],
        [350, 0],
      ],
    },
    { ...turn, emitter: emit({ interval: 60, life: 350, angles: [0, 0], fadeOut: 250 }) },
  );
  return { missile, copies };
};

export const drawMissile = async (
  folder: string,
  suffix: string,
  texture: string,
  drawing: TDrawing,
  size: number,
  spin?: number,
): Promise<void> => {
  const { missile, copies } = await drawFlyer(folder, texture, drawing, size, spin);
  await writeFile(join(folder, `missile${suffix}.json`), JSON.stringify([missile]));
  await writeFile(join(folder, `trail${suffix}.json`), JSON.stringify([copies]));
};

type TBounds = readonly [left: number, top: number, right: number, bottom: number];
/**
 * The light around the better form of a weapon in the hand: its own shape, blurred. Both places are
 * from the `parts.json` of the original's form that it is made from.
 */
export const drawHalo = async (
  held: string | Buffer,
  target: string,
  [left, top, right, bottom]: TBounds,
  around: TBounds,
  [red, green, blue]: readonly [number, number, number],
): Promise<void> => {
  const [width, height] = [around[2] - around[0], around[3] - around[1]];
  const shape = await sharp(held)
    .extract({ left: 0, top: 0, width: right - left, height: bottom - top })
    .png()
    .toBuffer();
  const placed = await sharp({ create: { width, height, channels: 4, background: CLEAR } })
    .composite([{ input: shape, left: left - around[0], top: top - around[1] }])
    .png()
    .toBuffer();
  const blurred = await sharp(placed).blur(4).png().toBuffer();
  const light = await recolor(blurred, ([, , , alpha]) => [red, green, blue, alpha * 0.85]);
  await sharp(light).webp({ quality: 92 }).toFile(target);
};
