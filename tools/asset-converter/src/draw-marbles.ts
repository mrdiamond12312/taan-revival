import { cp, mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import type { TMapSprite } from '@taan/game';
import sharp from 'sharp';

import { MARBLES_EMBLEM } from './draw-emblems';
import {
  compose,
  drawButton,
  drawHalo,
  drawHoles,
  drawMissile,
  drawRating,
  drawSeals,
  EDGE,
  outline,
  paintAt,
  recolor,
  type TColors,
  type TDrawing,
  tint,
  write,
  writeName,
} from './paint';

/*
 * The bag of marbles: the user's idea, magical but in the way of the original, with the bag and, in the
 * color of the marbles, the fire of the dynamite.
 */
const STAR = 'M0 -10 C1 -2 2 -1 10 0 C2 1 1 2 0 10 C-1 2 -2 1 -10 0 C-2 -1 -1 -2 0 -10Z';
const star = (x: number, y: number, size: number) =>
  `<path d="${STAR}" fill="#fff" transform="translate(${x} ${y}) scale(${size})"/>`;
/** Glass like the original's fish bowl, with a small night sky in it. */
const drawMarble = ([light, middle, dark]: TColors, glow: string): TDrawing => ({
  light: `<circle cx="50" cy="50" r="40" fill="${glow}" opacity="0.6"/>`,
  body: `
    <defs>
      <radialGradient id="glass" cx="0.42" cy="0.75" r="0.8"><stop offset="0" stop-color="${middle}"/><stop offset="1" stop-color="${dark}"/></radialGradient>
      <clipPath id="ball"><circle cx="50" cy="50" r="38"/></clipPath>
    </defs>
    <g clip-path="url(#ball)">
      <circle cx="50" cy="50" r="38" fill="url(#glass)"/>
      <path d="M12 62 C30 80 44 34 62 46 C76 56 82 40 92 32" fill="none" stroke="${light}" stroke-width="11" opacity="0.55" filter="url(#soft)"/>
      <path d="M20 70 C38 82 46 42 62 50 C74 58 82 48 88 38" fill="none" stroke="${light}" stroke-width="2.4" opacity="0.7"/>
      <circle cx="50" cy="50" r="38" fill="none" stroke="${EDGE}" stroke-width="10" opacity="0.45" filter="url(#soft)"/>
      <path d="M30 80 Q50 92 72 78" fill="none" stroke="${light}" stroke-width="5" opacity="0.6" filter="url(#soft)"/>
      ${star(56, 58, 1.3)}${star(36, 60, 0.6)}${star(68, 40, 0.6)}
    </g>
    <circle cx="50" cy="50" r="38" fill="none" stroke="${EDGE}" stroke-width="3.6"/>
    <path d="M22 42 C24 30 34 21 46 20 C40 27 31 32 27 43Z" fill="#fff" opacity="0.85"/>
    <circle cx="25" cy="51" r="2.6" fill="#fff" opacity="0.7"/>`,
});

const BALL_EDGE = `<circle cx="50" cy="50" r="30" fill="none" stroke="${EDGE}" stroke-width="3.6"/>`;
/** A small world with a ring around it: what the better form has for marbles. `land` is what is on it. */
const drawPlanet = (
  [light, middle, dark]: TColors,
  [ringLight, ringDark]: [string, string],
  glow: string,
  land: string,
): TDrawing => {
  // The half of the ring in front, or the one behind the ball.
  const ring = (isFront: boolean) => {
    const arc = `M-1 50 A51 15 0 0 ${isFront ? 0 : 1} 101 50`;
    return `<g transform="rotate(-22 50 50)" fill="none" stroke-linecap="round"><path d="${arc}" stroke="${EDGE}" stroke-width="12"/><path d="${arc}" stroke="${ringDark}" stroke-width="7.5"/><path d="${arc}" stroke="${ringLight}" stroke-width="3.2"/></g>`;
  };
  return {
    light: `<circle cx="50" cy="50" r="36" fill="${glow}" opacity="0.75"/>`,
    body: `
    <defs>
      <radialGradient id="world" cx="0.35" cy="0.3" r="0.85"><stop offset="0" stop-color="${light}"/><stop offset="0.45" stop-color="${middle}"/><stop offset="1" stop-color="${dark}"/></radialGradient>
      <clipPath id="ball"><circle cx="50" cy="50" r="30"/></clipPath>
    </defs>
    ${ring(false)}
    <g clip-path="url(#ball)"><circle cx="50" cy="50" r="30" fill="url(#world)"/>${land}</g>
    ${BALL_EDGE}
    <path d="M28 44 C30 34 38 27 47 26 C42 32 35 36 32 45Z" fill="#fff" opacity="0.85"/>
    ${ring(true)}`,
  };
};

type TMarbles = Record<'plain' | 'power' | 'special', TDrawing>;
const MARBLES: TMarbles = {
  plain: drawMarble(['#9fe0f5', '#1f7fd6', '#0b2a78'], '#6fb8f0'),
  power: drawMarble(['#ffd27a', '#e2501c', '#6a160c'], '#f09050'),
  special: drawMarble(['#a8ecf0', '#8a5ad0', '#30195f'], '#b79af5'),
};
/** The earth, one of lava, and a sun that is about to go out. */
const PLANETS: TMarbles = {
  plain: drawPlanet(
    ['#9df0ff', '#2a8fe0', '#0a2c70'],
    ['#fff3c0', '#d9a93a'],
    '#7fd0ff',
    `<path d="M24 58 C34 50 42 58 46 66 C48 76 38 82 28 74Z M50 26 C62 28 68 36 62 44 C54 48 50 40 44 38Z M64 56 C74 52 80 58 78 66 C70 74 62 66 64 56Z" fill="#4fbf62" stroke="#1d6b45" stroke-width="1.6"/>`,
  ),
  power: drawPlanet(
    ['#7a4a40', '#3f2226', '#170a10'],
    ['#ffd68a', '#e0561c'],
    '#ff7a30',
    `<path d="M22 46 L36 50 L42 40 L52 48 L60 36 L80 42 M36 50 L40 64 L32 78 M52 48 L58 62 L74 66 M58 62 L54 80" fill="none" stroke="#ff5a14" stroke-width="5" stroke-linejoin="round"/><path d="M22 46 L36 50 L42 40 L52 48 L60 36 L80 42 M36 50 L40 64 L32 78 M52 48 L58 62 L74 66 M58 62 L54 80" fill="none" stroke="#ffe27a" stroke-width="1.8" stroke-linejoin="round"/>`,
  ),
  special: drawPlanet(
    ['#e8b8ff', '#7a35d0', '#1c0a45'],
    ['#b8fff4', '#2aa8c0'],
    '#c88aff',
    `<path d="M50 50 C56 44 66 50 62 60 C56 72 36 68 34 52 C32 34 54 24 70 34 M50 50 C44 56 34 50 38 40" fill="none" stroke="#ffb8f0" stroke-width="4.5" opacity="0.8"/><circle cx="50" cy="50" r="5" fill="#fff"/>${star(66, 66, 0.6)}${star(36, 68, 0.5)}${star(62, 34, 0.5)}`,
  ),
};

/** The bag in the picture of the dynamite on someone's back, without what is in it. */
const BAG =
  'M4 46 L10 41 L14 36 L21 37 L27 34 L37 33 L40 37 L48 38 L46 46 L47 50 L51 58 L51 68 L46 75 L8 75 L0 69 L0 54Z';
const cutBag = async (output: string): Promise<Buffer> => {
  const picture = await sharp(join(output, 'outfits/dynamite/weapon_s_dynamite.webp'))
    .trim()
    .png()
    .toBuffer();
  const { width, height } = await sharp(picture).metadata();
  const mask = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><path d="${BAG}"/></svg>`,
  );
  return sharp(picture)
    .composite([{ input: mask, blend: 'dest-in' }])
    .png()
    .toBuffer();
};
/** What is green gets another color, and what is left of the red sticks is as dark as the inside. */
const dyeBag = async (
  output: string,
  inside: [number, number, number],
  dye: (red: number, green: number, blue: number) => [number, number, number],
) =>
  recolor(await cutBag(output), ([red, green, blue, alpha]) => {
    if (red > green * 1.5) return [...inside, alpha];
    return [...(green > red ? dye(red, green, blue) : ([red, green, blue] as const)), alpha];
  });

const drawBag = async (output: string): Promise<Buffer> =>
  compose(64, 79, [
    await paintAt(MARBLES.power, 6, 21, 28),
    await paintAt(MARBLES.special, 28, 20, 29),
    await paintAt(MARBLES.plain, 15, 12, 34),
    {
      input: await dyeBag(output, [40, 22, 58], (red, green, blue) => [
        red * 0.75 + green * 0.2,
        blue * 0.75,
        green * 1.02,
      ]),
      left: 3,
      top: 4,
    },
  ]);

/** Midnight blue, with a golden hem and a star on it. */
const BAG_TRIM = `
  <path d="M7 45 Q15 37 25 38 Q38 35 48 42" fill="none" stroke="${EDGE}" stroke-width="6.5" stroke-linecap="round"/>
  <path d="M7 45 Q15 37 25 38 Q38 35 48 42" fill="none" stroke="#e0a52c" stroke-width="4" stroke-linecap="round"/>
  <path d="M8 44 Q15 37.5 25 37.5 Q36 35 46 40" fill="none" stroke="#fff0a8" stroke-width="1.2" stroke-linecap="round"/>
  <path d="M30 47 L33 55 L41 55.5 L35 60.5 L37.5 69 L30 64 L22.5 69 L25 60.5 L19 55.5 L27 55Z" fill="#ffd257" stroke="${EDGE}" stroke-width="2" stroke-linejoin="round"/>
  <path d="M30 50 L31.8 56.5 L30 60 L25 57Z" fill="#fff6c8"/>`;
const drawStarBag = async (output: string): Promise<Buffer> =>
  compose(80, 90, [
    await paintAt(PLANETS.power, 4, 14, 46),
    await paintAt(PLANETS.special, 34, 12, 46),
    await paintAt(PLANETS.plain, 14, 0, 52),
    {
      input: await dyeBag(output, [10, 12, 34], (red, green, blue) => [
        red * 0.3,
        green * 0.32 + 8,
        blue * 0.55 + green * 0.2,
      ]),
      left: 14,
      top: 12,
    },
    {
      input: Buffer.from(
        `<svg xmlns="http://www.w3.org/2000/svg" width="56" height="78">${BAG_TRIM}</svg>`,
      ),
      left: 14,
      top: 12,
    },
  ]);

/** The dynamite's fire and smoke in the color of the marbles. */
const SMOKE = {
  'marbles/shot': [110, 150, 235],
  'marbles-power/shot': [235, 130, 90],
} as const;

/** The light around the holes. */
const LIGHT = [95, 130, 220] as const;
/** How much larger the dynamite's explosions are for these holes. */
const BLASTS = {
  'marbles/shot/explosion': 1,
  'marbles-power/shot/explosion': 1.35,
  'marbles/shot/explosion-special': 1.6,
};

/** After the weapons of the original. `output` is the folder of all assets. */
export const drawMarbles = async (output: string): Promise<void> => {
  const weapons = join(output, 'weapons');
  await mkdir(join(output, 'ui'), { recursive: true });

  const marbles = join(weapons, 'marbles');
  await cp(join(weapons, 'dynamite'), marbles, { recursive: true });
  await cp(join(weapons, 'dynamite-power'), `${marbles}-power`, { recursive: true });
  for (const [folder, [red, green, blue]] of Object.entries(SMOKE)) {
    for (const name of ['cannon_explosion_tex', 'cannon_explosion_tex_02']) {
      const original = join(weapons, folder.replace('marbles', 'dynamite'), `${name}.webp`);
      await sharp(await tint(original, [red, green, blue]))
        .webp({ quality: 92 })
        .toFile(join(weapons, folder, `${name}.webp`));
    }
  }
  await drawHoles(weapons, 'marbles', LIGHT);
  for (const [name, larger] of Object.entries(BLASTS)) {
    const path = join(weapons, `${name}.json`);
    const scene = JSON.parse(await readFile(path, 'utf8')) as TMapSprite[];
    const blast = scene.map(({ rect: { x, y, width, height }, ...rest }) => ({
      ...rest,
      rect: { x: x * larger, y: y * larger, width: width * larger, height: height * larger },
    }));
    await writeFile(path, JSON.stringify(blast));
  }
  const better = `${marbles}2`;
  await cp(join(marbles, 'shot'), join(better, 'shot'), { recursive: true });
  await cp(`${marbles}-power`, `${better}-power`, { recursive: true });
  const drawAll = async (form: string, { plain, power, special }: TMarbles, sizes: number[]) => {
    const [small, large, heavy] = sizes;
    if (!small || !large || !heavy) throw new Error('Three sizes');
    await drawMissile(join(form, 'shot'), '', 'marble', plain, small, 700);
    await drawMissile(join(form, 'shot'), '-special', 'marble-special', special, large, 700);
    await drawMissile(join(`${form}-power`, 'shot'), '', 'marble', power, heavy, 700);
  };
  await drawAll(marbles, MARBLES, [40, 66, 52]);
  // Larger, as only the ball in the middle of the ring is as large as a marble.
  await drawAll(better, PLANETS, [50, 82, 65]);
  const bag = await outline(await drawBag(output), 1, 0.7);
  await write(join(marbles, 'icon.webp'), 128, 128, [{ input: bag, left: 32, top: 22 }]);
  const starBag = await outline(await drawStarBag(output), 1, 0.7);
  await write(join(better, 'icon.webp'), 128, 128, [{ input: starBag, left: 24, top: 18 }]);
  await writeName(marbles, 'Túi bi', 11);
  await drawButton(join(marbles, 'special-button.webp'), MARBLES.special);
  await drawSeals(weapons, marbles, 'dynamite', MARBLES_EMBLEM);
  await drawRating(join(output, 'ui/gauge-marbles.webp'), [2.5, 4, 3.5, 4, 3.5, 3.5]);
  console.log('weapon marbles');
};

/** In the hands of its owner, after the dynamite, with the names of its textures. */
export const drawHeldMarbles = async (output: string): Promise<void> => {
  const outfits = join(output, 'outfits');
  for (const [form, original, { plain, special }, size] of [
    ['marbles', 'dynamite', MARBLES, 44],
    ['marbles2', 'dynamite2', PLANETS, 54],
  ] as const) {
    const bag = join(outfits, form);
    await cp(join(outfits, original), bag, { recursive: true });
    const left = 32 - size / 2;
    for (const [name, drawing] of [
      ['01', plain],
      ['02', special],
    ] as const) {
      // Two pictures below each other, which take turns.
      const layers = [
        await paintAt(drawing, left, left, size),
        await paintAt(drawing, left, 64 + left, size),
      ];
      await write(join(bag, `weapon_dynamite_thing_${name}.webp`), 64, 128, layers);
    }
    await write(join(bag, 'weapon_dynamite_thing_special.webp'), 64, 64, [
      await paintAt({ body: '', light: special.light ?? '' }, left, left, size),
    ]);
  }
  await write(join(outfits, 'marbles/weapon_s_dynamite.webp'), 64, 128, [
    { input: await drawBag(output), left: 0, top: 0 },
  ]);
  const held = join(outfits, 'marbles2/weapon_s_dynamite.webp');
  await write(held, 128, 128, [{ input: await drawStarBag(output), left: 0, top: 0 }]);
  await drawHalo(
    held,
    join(outfits, 'marbles2/weapon_s_dynamite_effect.webp'),
    [32, -85, 112, 5],
    [21, -91, 120, 7],
    [150, 170, 255],
  );
};
