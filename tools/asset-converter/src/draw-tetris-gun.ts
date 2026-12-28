import { cp, mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import type { TMapSprite } from '@taan/game';
import sharp from 'sharp';

import { drawFlash, drawSpark, picture, SQUARE } from './draw-bonus';
import { INVADER_EMBLEM } from './draw-emblems';
import {
  compose,
  drawButton,
  drawFlyer,
  drawHalo,
  drawHoles,
  drawRating,
  drawSeals,
  EDGE,
  emit,
  outline,
  paint,
  paintAt,
  pixelate,
  recolor,
  sprite,
  type TColors,
  type TDrawing,
  write,
  writeName,
} from './paint';

/*
 * The tetris gun, the user's idea: it shoots a flying saucer that it steers by radio, which is out of reach at the top of its way and
 * leaves a brick that drops straight down and clears lines where it lands. Held like the original's gun. It was a throwing knife at first, and is still called `gravitydagger` in the rules.
 */
const ID = 'gravitydagger';

/** One cell of a brick, in seven by seven pixels: an edge, light from above, and a shine in the corner. */
const drawCell = (x: number, y: number, size: number, [light, middle, dark]: TColors): string => {
  const pixel = size / 7;
  const fill = (left: number, top: number, width: number, height: number, color: string) =>
    `<rect x="${x + left * pixel}" y="${y + top * pixel}" width="${width * pixel}" height="${height * pixel}" fill="${color}"/>`;
  return [
    fill(-0.4, -0.4, 7.8, 7.8, EDGE),
    fill(1, 1, 5, 5, dark),
    fill(1, 1, 4, 4, light),
    fill(2, 2, 3, 3, middle),
    fill(1, 1, 1, 1, '#fff'),
  ].join('');
};

/** Lying on their sides: they turn a quarter before they drop. */
const SHAPES = {
  i: ['####'],
  t: ['.#', '##', '.#'],
  s: ['#.', '##', '.#'],
  l: ['##', '.#', '.#'],
} satisfies Record<string, string[]>;
type TShape = keyof typeof SHAPES;

const COLORS: Record<TShape, TColors> = {
  i: ['#b8f4ff', '#35b4dc', '#14608c'],
  t: ['#e6b4ff', '#9a48cc', '#4d1b75'],
  s: ['#c9f59a', '#5db53a', '#256420'],
  l: ['#ffd9a0', '#ec8a2c', '#8f420f'],
};
/** Of the better form: gems in gold. */
const GEMS: Record<TShape, TColors> = {
  i: ['#ffffff', '#5ff0ff', '#0d79d8'],
  t: ['#ffe0ff', '#f04ae0', '#6a14b8'],
  s: ['#f4ffd0', '#7dff4a', '#0f9448'],
  l: ['#fff7c8', '#ffb01f', '#d8480c'],
};

const drawBrick = (shape: TShape, colors: TColors, glow: string, isGem: boolean): TDrawing => {
  const rows = SHAPES[shape];
  const size = 23;
  const [left, top] = [50 - ((rows[0]?.length ?? 0) * size) / 2, 50 - (rows.length * size) / 2];
  const cells = rows.flatMap((row, y) =>
    Array.from(row).flatMap((cell, x) =>
      cell === '#' ? [{ x: left + x * size, y: top + y * size }] : [],
    ),
  );
  const frame = isGem
    ? cells
        .map(
          ({ x, y }) =>
            `<rect x="${x - 5}" y="${y - 5}" width="${size + 10}" height="${size + 10}" fill="#ffc93a" stroke="${EDGE}" stroke-width="3.5"/>`,
        )
        .join('') +
      cells
        .map(
          ({ x, y }) =>
            `<rect x="${x - 5}" y="${y - 5}" width="${size + 10}" height="${size + 10}" fill="#ffc93a"/>`,
        )
        .join('')
    : '';
  const shine = isGem
    ? cells
        .map(({ x, y }) =>
          [
            [2, 4],
            [3, 3],
            [4, 2],
          ]
            .map(
              ([left = 0, top = 0]) =>
                `<rect x="${x + (left * size) / 7}" y="${y + (top * size) / 7}" width="${size / 7}" height="${size / 7}" fill="#fff"/>`,
            )
            .join(''),
        )
        .join('')
    : '';
  return {
    light: cells
      .map(
        ({ x, y }) =>
          `<rect x="${x - 3}" y="${y - 3}" width="${size + 6}" height="${size + 6}" fill="${glow}" opacity="0.75"/>`,
      )
      .join(''),
    body: '',
    clean: `${frame}${cells.map(({ x, y }) => drawCell(x, y, size, colors)).join('')}${shine}`,
  };
};

type TSaucer = { color: string; glow: string; shape: string[] };
type TAlien = [body: string, eyes: string];
/** An invader of an old arcade game, in the way of those: `o` is an eye. */
const ALIEN = ['#.....#', '.#.#.#.', '.#####.', '##o#o##', '#######', '.#.#.#.', '#.....#'];
const drawAlien = (x: number, y: number, size: number, [body, eyes]: TAlien): string => {
  const pixels = ALIEN.flatMap((row, down) =>
    Array.from(row).flatMap((kind, across) =>
      kind === '.' ? [] : [{ left: x + across * size, top: y + down * size, isEye: kind === 'o' }],
    ),
  );
  const draw = (grown: number, colorOf: (isEye: boolean) => string) =>
    pixels
      .map(
        ({ left, top, isEye }) =>
          `<rect x="${left - grown}" y="${top - grown}" width="${size + 2 * grown}" height="${size + 2 * grown}" fill="${colorOf(isEye)}"/>`,
      )
      .join('');
  return `${draw(1.3, () => EDGE)}${draw(0.15, (isEye) => (isEye ? eyes : body))}`;
};
/** What such a game is full of, but none of its own: `o` is a hole for an eye, `g` is gold. */
const SAUCER = [
  '.....#####.....',
  '...#########...',
  '..###########..',
  '.##o##o#o##o##.',
  '###############',
  '..###.###.###..',
  '...#...#...#...',
];
const CRAB = [
  '..#.......#..',
  '#..#.....#..#',
  '#.#########.#',
  '####o###o####',
  '#############',
  '.###########.',
  '...#.....#...',
  '..#..#.#..#..',
];
const KING = [
  '...g..g..g...',
  '...ggggggg...',
  '....#####....',
  '..#########..',
  '.###########.',
  '.##oo###oo##.',
  '.###########.',
  '...##.#.##...',
  '..##.....##..',
  '.#..#...#..#.',
];
const GOLD = '#ffd257';
const drawSaucer = ({ color, glow, shape }: TSaucer, isGem: boolean): TDrawing => {
  const width = shape[0]?.length ?? 1;
  const size = 104 / Math.max(width, 13);
  const cells = shape.flatMap((row, y) =>
    Array.from(row).flatMap((kind, x) =>
      kind === '.'
        ? []
        : [{ x: 50 + (x - width / 2) * size, y: 50 + (y - shape.length / 2) * size, kind }],
    ),
  );
  const draw = (grown: number, colorOf: (kind: string) => string) =>
    cells
      .map(
        ({ x, y, kind }) =>
          `<rect x="${x - grown}" y="${y - grown}" width="${size + 2 * grown}" height="${size + 2 * grown}" fill="${colorOf(kind)}"/>`,
      )
      .join('');
  return {
    light: `<g opacity="0.7">${draw(3, () => glow)}</g>`,
    body: '',
    clean: `${isGem ? `${draw(3.6, () => EDGE)}${draw(2.2, () => GOLD)}` : draw(2.4, () => EDGE)}${draw(0.1, (kind) => ({ o: EDGE, g: GOLD })[kind] ?? color)}`,
  };
};

type TKind = 'plain' | 'power' | 'special';
type TGun = {
  body: TColors;
  trim: TColors;
  screen: [string, string];
  grip: [string, string];
  /** Behind the glass. */
  alien: TAlien;
  cells: Record<TShape, TColors>;
  /** On top of it all. */
  more: string;
};
/**
 * Half an old game pad, with its muzzle to the left as the original's gun is drawn: an invader waits in the
 * glass behind the muzzle.
 */
const drawGunBody = ({ body, trim, screen, grip, alien, cells, more }: TGun): string => {
  // A brick for a magazine.
  const magazine = [
    [44, 62],
    [54, 62],
    [54, 72],
    [54, 82],
  ]
    .map(([x = 0, y = 0]) => drawCell(x, y, 10, cells.t))
    .join('');
  const shown = [
    [55, 55, 's'],
    [59, 55, 's'],
    [59, 51, 's'],
    [63, 51, 's'],
    [67, 55, 'l'],
    [67, 51, 'l'],
    [67, 47, 'l'],
  ] as const;
  return `
    <defs>
      <linearGradient id="shell" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${body[0]}"/><stop offset="0.45" stop-color="${body[1]}"/><stop offset="1" stop-color="${body[2]}"/></linearGradient>
      <linearGradient id="trim" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${trim[2]}"/><stop offset="0.25" stop-color="${trim[0]}"/><stop offset="0.6" stop-color="${trim[1]}"/><stop offset="1" stop-color="${trim[2]}"/></linearGradient>
      <linearGradient id="grip" x1="0" y1="0" x2="0.6" y2="1"><stop offset="0" stop-color="${grip[0]}"/><stop offset="1" stop-color="${grip[1]}"/></linearGradient>
    </defs>
    ${magazine}
    <path d="M52 26 L55 20 H70 L73 26 V38 H52Z" fill="${cells.l[1]}" stroke="${EDGE}" stroke-width="3" stroke-linejoin="round"/>
    <path d="M57 24 V31 M62.5 24 V31 M68 24 V31" stroke="${EDGE}" stroke-width="2.2" stroke-linecap="round"/>
    <path d="M46 34 L42 12" stroke="${EDGE}" stroke-width="6" stroke-linecap="round"/><path d="M46 34 L42 12" stroke="#d8d4d4" stroke-width="2.6"/><circle cx="42" cy="11" r="5" fill="#e3262e" stroke="${EDGE}" stroke-width="2.6"/><path d="M33 17 A10 10 0 0 1 35 4 M51 4 A10 10 0 0 1 52 16" fill="none" stroke="${EDGE}" stroke-width="2.6" stroke-linecap="round"/>
    <path d="M76 36 L80 29 L93 31 L91 40Z" fill="url(#trim)" stroke="${EDGE}" stroke-width="2.8" stroke-linejoin="round"/>
    <rect x="8" y="33" width="30" height="31" fill="#cfeef5" stroke="${EDGE}" stroke-width="3"/>
    ${drawAlien(12.6, 40, 3, alien)}
    <path d="M13 38 H33" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity="0.85"/>
    <path d="M9 26 H-4 Q-8 26 -8 31 V66 Q-8 71 -4 71 H9 Q12 71 12 66 V31 Q12 26 9 26Z" fill="url(#trim)" stroke="${EDGE}" stroke-width="3.2"/>
    <path d="M-2 28 V69 M6 28 V69" stroke="${EDGE}" stroke-width="2.2" opacity="0.75"/>
    <rect x="34" y="30" width="8" height="37" rx="2" fill="url(#trim)" stroke="${EDGE}" stroke-width="3"/>
    <path d="M41 36 Q42 34 46 34 H82 C95 34 101 44 103 58 C105 70 105 80 99 84 C92 87 88 79 84 71 Q81 64 75 64 H46 Q41 64 41 60Z" fill="url(#shell)" stroke="${EDGE}" stroke-width="3.2" stroke-linejoin="round"/>
    <path d="M88 40 C98 46 101 58 101 70 C101 78 99 82 97 82 C92 82 90 74 86 66 C92 60 92 50 88 40Z" fill="url(#grip)" stroke="${EDGE}" stroke-width="2"/>
    <path d="M46 37.5 H80" stroke="#fff" stroke-width="2" stroke-linecap="round" opacity="0.7"/>
    <path d="M45.5 46 H48.5 V49 H51.5 V52 H48.5 V55 H45.5 V52 H42.8 V49 H45.5Z" fill="#3a3640" stroke="${EDGE}" stroke-width="1.6"/>
    <rect x="53" y="42" width="20" height="19" rx="1.5" fill="${screen[1]}" stroke="${EDGE}" stroke-width="2.2"/><rect x="55" y="44" width="16" height="15" fill="${screen[0]}"/>
    ${shown.map(([x, y, shape]) => `<rect x="${x}" y="${y}" width="4" height="4" fill="${cells[shape][1]}" stroke="${EDGE}" stroke-width="0.7"/>`).join('')}
    <circle cx="81" cy="44.5" r="3.6" fill="#e3262e" stroke="${EDGE}" stroke-width="1.8"/><circle cx="80" cy="55" r="3.6" fill="#ffd257" stroke="${EDGE}" stroke-width="1.8"/>
    ${more}`;
};

type TLook = {
  gun: TGun;
  saucers: Record<TKind, TSaucer>;
  bricks: Record<TShape, TColors>;
  glow: Record<TKind, string>;
  isGem: boolean;
  /** Around the gun before the special shot. */
  light: readonly [number, number, number];
};
const GREEN: TAlien = ['#7fe04a', '#e3262e'];
const PINK: TAlien = ['#ff5ad0', '#fff27a'];
const LOOKS: Record<string, TLook> = {
  [ID]: {
    gun: {
      body: ['#f0ead8', '#c6beaa', '#847a6c'],
      trim: ['#b8b4b4', '#6c6870', '#34323a'],
      screen: ['#b6cc5a', '#4a5148'],
      grip: ['#d8584a', '#7a1f2c'],
      alien: GREEN,
      cells: COLORS,
      more: '',
    },
    saucers: {
      plain: { color: '#e83ae0', glow: '#ff8af8', shape: SAUCER },
      power: { color: '#4fd83a', glow: '#a8ff7a', shape: CRAB },
      special: { color: '#4a9cf0', glow: '#9acbff', shape: KING },
    },
    bricks: COLORS,
    glow: { plain: '#c8ecf5', power: '#ff9a6a', special: '#c89aff' },
    isGem: false,
    light: [255, 210, 58],
  },
  [`${ID}2`]: {
    gun: {
      body: ['#5a5568', '#2c2838', '#100d18'],
      trim: ['#fff0a0', '#e0a228', '#80500c'],
      screen: ['#5affe0', '#0b3a4a'],
      grip: ['#a050f0', '#3c1270'],
      alien: PINK,
      cells: GEMS,
      more: `<path d="M44 61 H76" stroke="#ffd257" stroke-width="2.6"/>
        <path d="M14 32 L18 21 L23 30 L27 21 L32 32Z" fill="#ffd257" stroke="${EDGE}" stroke-width="2.6" stroke-linejoin="round"/>
        <path d="M94 50 L99 57 L95 58 L98 68 L91 58 L95 57Z" fill="#ffd257" stroke="${EDGE}" stroke-width="1.4" stroke-linejoin="round"/>`,
    },
    saucers: {
      plain: { color: '#25e0e8', glow: '#8afaff', shape: SAUCER },
      power: { color: '#ff4a3a', glow: '#ffa05a', shape: CRAB },
      special: { color: '#b45aff', glow: '#e0a8ff', shape: KING },
    },
    bricks: GEMS,
    glow: { plain: '#7df0ff', power: '#ffb040', special: '#ff8af0' },
    isGem: true,
    light: [106, 255, 234],
  },
};

/** Painted, not in pixels as what it shoots: the user's wish. Smaller, as the wavering edges need some room. */
const drawGun = (gun: TGun): TDrawing => ({
  body: `<g transform="translate(4 4) scale(0.92)">${drawGunBody(gun)}</g>`,
});
/** To the right: for the hand and the icon, where the original's leans with its muzzle up. */
const mirror = ({ body }: TDrawing): TDrawing => ({
  body: `<g transform="translate(100 0) scale(-1 1)">${body}</g>`,
});

/** Pixels, in the order of the kinds: how large the saucer is, and what a brick is drawn in. */
const SIZES: Record<TKind, { saucer: number; brick: number }> = {
  plain: { saucer: 64, brick: 70 },
  power: { saucer: 84, brick: 104 },
  special: { saucer: 76, brick: 68 },
};
const SHAPE_IDS = Object.keys(SHAPES) as TShape[];

/** What the gun steers, and each brick that it may drop: the client takes one after the other. */
const drawShot = async (
  folder: string,
  suffix: string,
  look: TLook,
  kind: TKind,
): Promise<void> => {
  const { saucers, bricks, glow, isGem } = look;
  const size = SIZES[kind];
  const carrier = await drawFlyer(
    folder,
    `saucer${suffix}`,
    drawSaucer(saucers[kind], isGem),
    size.saucer,
  );
  await writeFile(join(folder, `bundle${suffix}.json`), JSON.stringify([carrier.missile]));
  const flyers = [];
  for (const shape of SHAPE_IDS) {
    const brick = drawBrick(shape, bricks[shape], glow[kind], isGem);
    flyers.push(await drawFlyer(folder, `brick-${shape}${suffix}`, brick, size.brick));
  }
  const write = (name: string, scene: TMapSprite[]) =>
    writeFile(join(folder, `${name}${suffix}.json`), JSON.stringify(scene));
  await write(
    'missile',
    flyers.map(({ missile }) => missile),
  );
  await write(
    'trail',
    flyers.map(({ copies }) => copies),
  );
  await drawLanding(folder, suffix, look, kind);
};

/** The last picture of `cells.webp`, after one for each shape: a cell that lights up. */
const WHITE = SHAPE_IDS.length;
/** Each letter is a cell in the color of that shape, from the bottom row up. */
const LINES: Record<TKind, { rows: string[]; cell: number; flash: number }> = {
  plain: { rows: ['iiitts'], cell: 20, flash: 130 },
  power: { rows: ['iitttlls', 'sslliitt', 'lliissst'], cell: 21, flash: 200 },
  special: { rows: ['ittlss', 'llssii'], cell: 18, flash: 130 },
};
/** Milliseconds, as the tones of `land` in `make-sounds.ts`: when a line lights up, the next one, and each step. */
const CLEAR = { start: 110, next: 200, light: 180, step: 36 };

/** One in the picture of all: on the grid of its own pixels, and in gold when it is a gem. */
const drawLineCell = (index: number, colors: TColors, isGem: boolean): string => {
  const left = index * 9;
  const gold = isGem ? `<rect x="${left + 1}" y="1" width="7" height="7" fill="${GOLD}"/>` : '';
  const [light, middle, dark] = colors;
  const [inset, size] = isGem ? [2, 5] : [1, 7];
  const fill = (from: number, width: number, color: string) =>
    `<rect x="${left + from}" y="${from}" width="${width}" height="${width}" fill="${color}"/>`;
  return `<rect x="${left}" y="0" width="9" height="9" fill="${EDGE}"/>${gold}${fill(inset, size, dark)}${fill(inset, size - 1, light)}${fill(inset + 1, size - 2, middle)}${fill(inset, 1, '#fff')}`;
};

/** From one moment on another value, at once: nothing fades smoothly on an old screen. */
const switchAt = (...changes: [at: number, value: number][]): [number, number][] =>
  changes.flatMap(([at, value], index): [number, number][] => {
    const before = changes[index - 1];
    return before
      ? [
          [at - 1, before[1]],
          [at, value],
        ]
      : [[at, value]];
  });

/** The brick locks where it lands, and the lines there are cleared from the middle outwards. */
const drawLanding = async (
  folder: string,
  suffix: string,
  { bricks, glow, isGem }: TLook,
  kind: TKind,
): Promise<void> => {
  const { rows, cell, flash } = LINES[kind];
  const count = SHAPE_IDS.length + 1;
  const white: TColors = ['#ffffff', '#ffffff', glow[kind]];
  const cells = [...SHAPE_IDS.map((shape) => bricks[shape]), white].map((colors, index) =>
    drawLineCell(index, colors, isGem),
  );
  await picture(9 * count, 9, cells.join(''))
    .resize(9 * count * 5, 45, { kernel: 'nearest' })
    .webp({ lossless: true })
    .toFile(join(folder, 'cells.webp'));
  const burst = await picture(192, 192, drawFlash(['#ffffff', glow[kind], '']), SQUARE)
    .png()
    .toBuffer();
  await sharp(await pixelate(burst, 8))
    .webp({ lossless: true })
    .toFile(join(folder, `land_flash${suffix}.webp`));
  const beam = [glow[kind], '#ffffff', '#ffffff', glow[kind]].map((color, y) => {
    const inset = y % 3 ? 0 : 3;
    return `<rect x="${inset}" y="${y}" width="${32 - 2 * inset}" height="1" fill="${color}"/>`;
  });
  await picture(32, 4, beam.join(''))
    .resize(256, 32, { kernel: 'nearest' })
    .webp({ lossless: true })
    .toFile(join(folder, `land_beam${suffix}.webp`));

  // Their edges lie on each other.
  const pitch = (cell * 8) / 9;
  const lines = rows.flatMap((row, line): TMapSprite[] => {
    const lit = CLEAR.start + line * CLEAR.next;
    const gone = lit + CLEAR.light;
    const y = -line * pitch;
    const width = row.length * pitch;
    const frame = (at: number, index: number) => ({ at, x: index / count, y: 0 });
    const blocks = Array.from(row).map((letter, index): TMapSprite => {
      const across = index - (row.length - 1) / 2;
      const color = SHAPE_IDS.indexOf(letter as TShape);
      const end = gone + Math.floor(Math.abs(across)) * CLEAR.step;
      return {
        ...sprite('cells', cell, { fade: switchAt([0, 1], [end, 0]) }),
        rect: { x: across * pitch - cell / 2, y: y - cell / 2, width: cell, height: cell },
        frameWidth: 1 / count,
        // White as it locks, and then with every other tone.
        frames: [
          frame(0, WHITE),
          frame(60, color),
          ...[0, 1, 2, 3, 4].map((tone) =>
            frame(lit + tone * CLEAR.step, tone % 2 ? color : WHITE),
          ),
        ],
        duration: 3000,
      };
    });
    const ray: TMapSprite = {
      ...sprite('land_beam', width, {
        fade: switchAt([0, 0], [gone, 1], [gone + 70, 0.6], [gone + 110, 0.3], [gone + 150, 0]),
      }),
      texture: `land_beam${suffix}`,
      blendMode: 'add',
      rect: { x: -width / 2 - 30, y: y - cell / 5, width: width + 60, height: cell * 0.4 },
    };
    const shards = sprite(
      'cells',
      cell * 0.5,
      {},
      {
        frames: [],
        frameWidth: 1 / count,
        emitter: emit({
          interval: 30,
          start: gone,
          end: gone + 90,
          angles: [-70, 70],
          count: 3,
          life: 550,
          extraLife: 250,
          area: { left: width / 2, right: width / 2, top: -y, bottom: y },
          velocity: [0, -230],
          gravity: [0, 800],
          speedSpread: 0.4,
          fadeOut: 120,
          randomFrames: count,
        }),
      },
    );
    return [...blocks, ray, shards];
  });
  const shock = sprite(
    `land_flash${suffix}`,
    flash,
    {
      fade: switchAt([0, 1], [90, 0.6], [140, 0]),
      scale: switchAt([0, 0.5], [40, 0.8], [90, 1]),
    },
    { blendMode: 'add' },
  );
  await writeFile(join(folder, `explosion${suffix}.json`), JSON.stringify([shock, ...lines]));
};

const TEXT = 'NO SIGNAL!';
/** Five by seven pixels each. */
const LETTERS: Partial<Record<string, string[]>> = {
  N: ['#...#', '##..#', '#.#.#', '#..##', '#...#', '#...#', '#...#'],
  O: ['.###.', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  S: ['.####', '#....', '#....', '.###.', '....#', '....#', '####.'],
  I: ['#####', '..#..', '..#..', '..#..', '..#..', '..#..', '#####'],
  G: ['.####', '#....', '#....', '#..##', '#...#', '#...#', '.####'],
  A: ['.###.', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  L: ['#....', '#....', '#....', '#....', '#....', '#....', '#####'],
  '!': ['..#..', '..#..', '..#..', '..#..', '..#..', '.....', '..#..'],
};
/** With an edge around it, and red and blue that have come apart. */
const drawText = (): string => {
  const pixels = Array.from(TEXT).flatMap((letter, index) =>
    (LETTERS[letter] ?? []).flatMap((row, y) =>
      Array.from(row).flatMap((kind, x) =>
        kind === '#' ? [{ x: index * 6 + x + 2, y: y + 2 }] : [],
      ),
    ),
  );
  const draw = (left: number, top: number, size: number, color: string) =>
    pixels
      .map(
        ({ x, y }) =>
          `<rect x="${x + left}" y="${y + top}" width="${size}" height="${size}" fill="${color}"/>`,
      )
      .join('');
  return `<g transform="scale(2)">${draw(-1, -1, 3, EDGE)}${draw(-0.5, 0, 1, '#ff4a3a')}${draw(0.5, 0, 1, '#4ae8ff')}${draw(0, 0, 1, '#fff')}</g>`;
};

/** The signal is lost: a flash, static, and what a television says then. */
const drawLost = async (folder: string): Promise<void> => {
  await mkdir(folder, { recursive: true });
  const colors: TColors = ['#ffffff', '#a9f0ff', '#5aa8e0'];
  await picture(TEXT.length * 12 + 8, 22, drawText())
    .resize((TEXT.length * 12 + 8) * 3, 66, { kernel: 'nearest' })
    .webp({ lossless: true })
    .toFile(join(folder, 'lost_text.webp'));
  const pixel = `<rect x="14" y="14" width="72" height="72" fill="#fff" stroke="${EDGE}" stroke-width="16"/>`;
  const textures: [name: string, size: number, content: string][] = [
    ['lost_flash', 256, drawFlash(colors)],
    ['lost_spark', 64, drawSpark(colors)],
    ['lost_pixel', 24, pixel],
  ];
  for (const [name, size, content] of textures) {
    const drawn = await picture(size, size, content, SQUARE).png().toBuffer();
    await sharp(await pixelate(drawn, size / 16))
      .webp({ lossless: true })
      .toFile(join(folder, `${name}.webp`));
  }
  const burst = { interval: 40, end: 40, angles: [-180, 180] as [number, number] };
  const scene: TMapSprite[] = [
    sprite(
      'lost_flash',
      120,
      {
        fade: [
          [0, 1],
          [240, 0],
        ],
        scale: [
          [0, 0.3],
          [110, 1],
          [240, 0.5],
        ],
        turn: [
          [0, 0],
          [240, 45],
        ],
      },
      { blendMode: 'add' },
    ),
    sprite(
      'lost_spark',
      16,
      {},
      {
        blendMode: 'add',
        emitter: emit({ ...burst, count: 9, life: 420, velocity: [0, -170], fadeOut: 250 }),
      },
    ),
    sprite(
      'lost_pixel',
      9,
      {
        turn: [
          [0, 0],
          [700, 540],
        ],
      },
      {
        emitter: emit({
          ...burst,
          count: 7,
          life: 600,
          velocity: [0, -140],
          gravity: [0, 420],
          speedSpread: 0.4,
        }),
      },
    ),
    // Flickers above it.
    {
      ...sprite('lost_text', 160, {
        fade: [
          [0, 0],
          [60, 1],
          [130, 0.2],
          [180, 1],
          [560, 1],
          [610, 0.3],
          [660, 1],
          [900, 0],
        ],
      }),
      rect: { x: -80, y: -88, width: 160, height: 27.5 },
    },
  ];
  await writeFile(join(folder, 'lost.json'), JSON.stringify(scene));
};

/** After the weapons of the original. `output` is the folder of all assets. */
export const drawTetrisGun = async (output: string): Promise<void> => {
  const weapons = join(output, 'weapons');
  const folder = join(weapons, ID);
  await cp(join(weapons, 'flyingdagger'), folder, { recursive: true });
  for (const [form, look] of Object.entries(LOOKS)) {
    const shot = join(weapons, form, 'shot');
    const powerShot = join(weapons, `${form}-power`, 'shot');
    await cp(join(weapons, 'flyingdagger/shot'), shot, { recursive: true });
    await cp(join(weapons, 'flyingdagger-power/shot'), powerShot, { recursive: true });
    await drawShot(shot, '', look, 'plain');
    await drawShot(shot, '-special', look, 'special');
    await drawShot(powerShot, '', look, 'power');
    const icon = await outline(await paint(mirror(drawGun(look.gun)), 96, -52), 1, 0.7);
    await write(join(weapons, form, 'icon.webp'), 128, 128, [{ input: icon, left: 16, top: 16 }]);
  }
  await drawHoles(weapons, ID, [120, 190, 205]);
  await drawLost(join(output, 'effects', ID));
  await writeName(folder, 'Súng Xếp Hình', 10);
  const special = LOOKS[ID]?.saucers.special;
  if (special) await drawButton(join(folder, 'special-button.webp'), drawSaucer(special, false));
  await drawSeals(weapons, folder, 'flyingdagger', INVADER_EMBLEM);
  await mkdir(join(output, 'ui'), { recursive: true });
  // Estimates, from how its numbers compare with the other weapons'.
  await drawRating(join(output, `ui/gauge-${ID}.webp`), [2.5, 4.5, 4, 3.5, 3.5, 2]);
  console.log(`weapon ${ID}`);
};

/** How the gun lies in each of the four pictures of a shot: swung up, held, and kicked back twice. */
const RECOIL = [
  { turn: 40, x: 4, y: -6 },
  { turn: 14, x: 0, y: 0 },
  { turn: 18, x: 4, y: 0 },
  { turn: 22, x: 7, y: 1 },
];
const CELL_SIZE = 128;
/** Where the middle of the original's gun is in them. */
const MIDDLE = { x: 63, y: 70 };
const SHOT_SIZE = 110;

/** In the hands of its owner, after the gun, with the names of its textures. */
export const drawHeldTetrisGun = async (output: string): Promise<void> => {
  for (const [form, { gun, light, bricks }] of Object.entries(LOOKS)) {
    const folder = join(output, 'outfits', form);
    const original = form.replace(ID, 'gun');
    await cp(join(output, 'outfits', original), folder, { recursive: true });
    const place = ({ turn, x, y }: (typeof RECOIL)[number], drawing: TDrawing) =>
      paintAt(drawing, MIDDLE.x + x - SHOT_SIZE / 2, MIDDLE.y + y - SHOT_SIZE / 2, SHOT_SIZE, turn);
    const shots = await Promise.all(
      RECOIL.map(async (pose, index) => ({
        input: await compose(CELL_SIZE, CELL_SIZE, [await place(pose, drawGun(gun))]),
        left: (index % 2) * CELL_SIZE,
        top: Math.floor(index / 2) * CELL_SIZE,
      })),
    );
    await write(join(folder, 'weapon_gun_shot.webp'), CELL_SIZE * 2, CELL_SIZE * 2, shots);

    // Its picture starts 39 pixels lower than those of the shot, by the places in `parts.json`.
    const [, steady] = shots;
    if (!steady) throw new Error('No gun');
    const part = await sharp(steady.input)
      .extract({ left: 0, top: 39, width: CELL_SIZE, height: 64 })
      .png()
      .toBuffer();
    // The gun is taller than that, so its light fades to both edges.
    const lit = await recolor(part, ([red, green, blue, alpha], _x, y) => [
      red,
      green,
      blue,
      alpha * Math.min(1, y / 14, (63 - y) / 14),
    ]);
    const bounds = [0, 0, CELL_SIZE, 64] as const;
    await drawHalo(lit, join(folder, 'weapon_gun_special.webp'), bounds, bounds, light);

    // The shells that it throws out.
    const cells = SHAPE_IDS.slice(0, 1).map(async (shape) =>
      paintAt({ body: '', clean: drawCell(6, 6, 88, bricks[shape]) }, 8, 0, 16),
    );
    await write(join(folder, 'weapon_gun_effect.webp'), 32, 16, await Promise.all(cells));

    const upright = await sharp(await paint(mirror(drawGun(gun)), 200, -62))
      .trim()
      .toBuffer();
    const fitted = await sharp(upright).resize(62, 88, { fit: 'inside' }).png().toBuffer();
    const { width, height } = await sharp(fitted).metadata();
    await write(join(folder, 'weapon_s_gun.webp'), 64, 128, [
      { input: fitted, left: Math.round((64 - width) / 2), top: Math.round((92 - height) / 2) },
    ]);
  }
  const better = join(output, 'outfits', `${ID}2`);
  await drawHalo(
    join(better, 'weapon_s_gun.webp'),
    join(better, 'weapon_s_gun_effect_01.webp'),
    [42, -88, 106, 4],
    [19, -101, 130, 8],
    [110, 255, 235],
  );
};
