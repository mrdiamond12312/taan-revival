import { copyFile, cp, mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import type { TMapSprite } from '@taan/game';

import { drawBonus } from './draw-bonus';
import { BOOMERANG_EMBLEM } from './draw-emblems';
import {
  drawButton,
  drawHalo,
  drawMissile,
  drawRating,
  drawSeals,
  EDGE,
  emit,
  outline,
  paint,
  sprite,
  type TDrawing,
  write,
  writeName,
} from './paint';

/*
 * The original has no boomerang. This one is carved from the wood of its hammer, with the same rope
 * and stone. How it is thrown, its sounds and holes are the hammer's too.
 */
const ARM =
  'M50 18 C43 18 37 22 31 28 L5 57 C0 63 1 71 7 74 C13 76 18 73 22 69 L45 45 Q50 41 55 45 L78 69 C82 73 87 76 93 74 C99 71 100 63 95 57 L69 28 C63 22 57 18 50 18Z';
const TIPS = 'M-5 50 L12 49 L29 64 L22 85 L-5 85Z M105 50 L88 49 L71 64 L78 85 L105 85Z';
const mirrored = (content: string) =>
  `${content}<g transform="translate(100 0) scale(-1 1)">${content}</g>`;

type TLook = { wood: [string, string, string]; tip: [string, string]; rope: [string, string] };
const drawBody = ({ wood, tip, rope }: TLook, more = '', behind = ''): string => `
  <defs>
    <linearGradient id="wood" x1="0" y1="0" x2="0.25" y2="1">
      <stop offset="0" stop-color="${wood[0]}"/><stop offset="0.45" stop-color="${wood[1]}"/><stop offset="1" stop-color="${wood[2]}"/>
    </linearGradient>
    <linearGradient id="tip" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${tip[0]}"/><stop offset="1" stop-color="${tip[1]}"/>
    </linearGradient>
    <clipPath id="arms"><path d="${ARM}"/></clipPath>
  </defs>
  ${behind}
  <g clip-path="url(#arms)">
    <path d="${ARM}" fill="url(#wood)"/>
    <path d="${TIPS}" fill="url(#tip)" stroke="${EDGE}" stroke-width="2"/>
    <path d="M20 74 L45 48 Q50 44 55 48 L80 74" fill="none" stroke="${EDGE}" stroke-width="9" opacity="0.4" filter="url(#soft)"/>
    ${mirrored(`<path d="M8 60 L33 32 Q42 23 50 23" fill="none" stroke="#ffe3b0" stroke-width="3.5" opacity="0.55" filter="url(#soft)"/>
      <path d="M8 60 L34 31 Q40 25 46 23" fill="none" stroke="#fff3d8" stroke-width="1.3" opacity="0.65"/>
      <path d="M21 56 L36 39 M28 57 L38 47" fill="none" stroke="${wood[2]}" stroke-width="1.4" opacity="0.9"/>
      <circle cx="9" cy="66" r="1.8" fill="${EDGE}" opacity="0.45"/><circle cx="16" cy="62" r="1.3" fill="${EDGE}" opacity="0.4"/><circle cx="14" cy="69" r="1.1" fill="${EDGE}" opacity="0.4"/>`)}
  </g>
  <path d="${ARM}" fill="none" stroke="${EDGE}" stroke-width="3.2" stroke-linejoin="round"/>
  ${['M41 20 L56 43', 'M59 20 L44 43']
    .map(
      (
        line,
      ) => `<g fill="none" stroke-linecap="round"><path d="${line}" stroke="${EDGE}" stroke-width="8.5"/>
        <path d="${line}" stroke="${rope[1]}" stroke-width="5.5"/>
        <path d="${line}" stroke="${rope[0]}" stroke-width="4" stroke-dasharray="1.5 4.2"/></g>`,
    )
    .join('')}
  ${more}`;

const WOOD: TLook = {
  wood: ['#f09a4a', '#cf6420', '#7d320f'],
  tip: ['#b3b384', '#6d7048'],
  rope: ['#fbe88a', '#d9a920'],
};
/** The grey iron of the hammer's special shot. */
const IRON: TLook = {
  wood: ['#b9b0ae', '#857a79', '#443c3d'],
  tip: ['#e8703a', '#8f2c12'],
  rope: ['#f0a050', '#a8431a'],
};
/** Of the better form: jade between bands of gold. */
const JADE: TLook = {
  wood: ['#5fd6a0', '#1f8f68', '#0b3f38'],
  tip: ['#ffe27a', '#b8791a'],
  rope: ['#fff0a0', '#d99a1c'],
};
const BLOOD_JADE: TLook = {
  wood: ['#f07a6a', '#b0282c', '#4c0d1c'],
  tip: ['#ffe27a', '#b8791a'],
  rope: ['#fff0a0', '#d99a1c'],
};

const PLAIN: TDrawing = { body: drawBody(WOOD) };
const POWER: TDrawing = {
  body: drawBody(
    IRON,
    `<circle cx="50" cy="31" r="4.5" fill="#d9d2cf" stroke="${EDGE}" stroke-width="2.4"/>`,
  ),
};

/** Steel along the outer edge of an arm, with barbs. */
const BLADE =
  'M50 2 L42 9 C35 10 28 14 23 19 L15 17 L16 26 L6 38 L-3 38 L0 46 C-7 55 -9 66 -4 79 L8 74 L30 50 L50 34Z';
const drawBladed = (look: TLook, gem: [string, string], glow: string): TDrawing => ({
  light: mirrored(`<path d="${BLADE}" fill="${glow}" opacity="0.7"/>`),
  body: drawBody(
    look,
    `<path d="M50 20 L58 31 L50 43 L42 31Z" fill="${gem[0]}" stroke="${EDGE}" stroke-width="2.6" stroke-linejoin="round"/>
    <path d="M50 22 L44 31 L50 31Z" fill="${gem[1]}"/>`,
    `<defs><linearGradient id="steel" x1="0" y1="0" x2="0.4" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="0.5" stop-color="#b9d3da"/><stop offset="1" stop-color="#6b8794"/></linearGradient></defs>
    ${mirrored(`<path d="${BLADE}" fill="url(#steel)" stroke="${EDGE}" stroke-width="3" stroke-linejoin="round"/>
    <path d="M46 10 C36 12 28 17 22 24 L4 46 C-1 54 -3 62 -2 70" fill="none" stroke="#fff" stroke-width="1.6" opacity="0.9"/>`)}`,
  ),
});
const BLADED = drawBladed(JADE, ['#e3262e', '#ffb3a8'], '#7dffd0');
const BLADED_POWER = drawBladed(BLOOD_JADE, ['#22b58a', '#c6ffe9'], '#ff8a70');

/** From its root to the right. */
const drawFeather = (
  [x, y]: [number, number],
  turn: number,
  length: number,
  width: number,
  color: string,
  shade: string,
) =>
  `<g transform="translate(${x} ${y}) rotate(${turn})">
    <path d="M0 0 C${length * 0.2} ${-width} ${length * 0.75} ${-width} ${length} 0 C${length * 0.7} ${width * 0.9} ${length * 0.2} ${width} 0 0Z" fill="${color}" stroke="${EDGE}" stroke-width="3.2" stroke-linejoin="round"/>
    <path d="M${length * 0.3} ${width * 0.25} L${length * 0.8} ${width * 0.1}" stroke="${shade}" stroke-width="1.8" stroke-linecap="round"/>
  </g>`;
type TWings = {
  /** From the root of a feather to its tip. */
  fade: [string, string];
  shade: string;
  /** Of those behind, the innermost first, and of the short ones on top. */
  behind: [string, string, string, string];
  top: string;
  gem: [string, string];
};
/** White, and pink to the tip. */
const PINK: TWings = {
  fade: ['#ffffff', '#ffb0d8'],
  shade: '#f27fb8',
  behind: ['#f59ccb', '#f9b4d8', '#fccbe4', '#ffe0ef'],
  top: '#ffd3e8',
  gem: ['#e3262e', '#ffb3a8'],
};
/** Of a peacock, for the better form. */
const PEACOCK: TWings = {
  fade: ['#e9fff2', '#23c79a'],
  shade: '#e0a92a',
  behind: ['#2b3fa8', '#2a6fd0', '#22a5c8', '#5fdcc0'],
  top: '#ffe07a',
  gem: ['#8a3fe0', '#e2c4ff'],
};
const drawFade = ([root, tip]: TWings['fade']) =>
  `<defs><linearGradient id="feather" x1="0" y1="0" x2="1" y2="0">
  <stop offset="0.35" stop-color="${root}"/><stop offset="1" stop-color="${tip}"/>
</linearGradient></defs>`;
/** Two wings on a bend of gold. */
const drawWings = ({ fade, shade, behind, top, gem }: TWings, more = ''): TDrawing => ({
  clean: `${drawFade(fade)}${mirrored(
    [
      // Those near the bend first: the ones at the tip lie on top.
      drawFeather([40, 36], 100, 27, 8, behind[0], shade),
      drawFeather([35, 36], 113, 36, 8.5, behind[1], shade),
      drawFeather([30, 38], 122, 43, 9, behind[2], shade),
      drawFeather([27, 38], 131, 48, 9, behind[3], shade),
      drawFeather([42, 27], 138, 58, 10, 'url(#feather)', shade),
      drawFeather([43, 34], 112, 20, 7, top, shade),
      drawFeather([41, 30], 128, 28, 7.5, 'url(#feather)', shade),
      more,
    ].join(''),
  )}`,
  body: `
  <defs><linearGradient id="gold" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#ffe680"/><stop offset="0.5" stop-color="#e9a91c"/><stop offset="1" stop-color="#a8660c"/>
  </linearGradient></defs>
  <path d="M50 9 L60 17 L72 25 L66 36 L62 50 L50 54 L38 50 L34 36 L28 25 L40 17Z" fill="url(#gold)" stroke="${EDGE}" stroke-width="4" stroke-linejoin="round"/>
  <path d="M33 26 L42 20 L50 14" fill="none" stroke="#fff8cf" stroke-width="2.5" stroke-linecap="round"/>
  <path d="M50 20 L61 31 L50 42 L39 31Z" fill="${gem[0]}" stroke="${EDGE}" stroke-width="3" stroke-linejoin="round"/>
  <path d="M50 21.5 L40.5 31 L48 31Z" fill="${gem[1]}"/>`,
});
const SPECIAL = drawWings(PINK);
/** The eye of a peacock's feather. */
const drawEye = (x: number, y: number, turn: number) =>
  `<g transform="translate(${x} ${y}) rotate(${turn})"><ellipse rx="7" ry="4.6" fill="#ffd75a" stroke="${EDGE}" stroke-width="1.6"/><ellipse cx="1" rx="4.4" ry="3" fill="#1fa7d8"/><ellipse cx="1.6" rx="2.3" ry="1.7" fill="#25206e"/></g>`;
const CROWN = 'M50 14 L46 4 L42 13 L33 5 L34 18 L23 14 L31 27 L50 26Z';
const PEACOCK_SPECIAL = drawWings(
  PEACOCK,
  `${drawEye(6, 60, 138)}${drawEye(4, 69, 131)}${drawEye(12, 71, 122)}<path d="${CROWN}" fill="#ffd257" stroke="${EDGE}" stroke-width="3" stroke-linejoin="round"/>`,
);

/** Behind it in the hand, before the special shot. */
const drawSpecialLight = (color: string): TDrawing => ({
  body: '',
  light: mirrored(
    `<path d="M50 32 L18 70" stroke="${color}" stroke-width="20" stroke-linecap="round"/>`,
  ),
});

/** Four chips of it next to each other, light where they broke. */
const CHIPS = [
  'M8 58 L30 38 L88 30 L94 42 L70 56 L34 66Z',
  'M14 44 L52 28 L84 44 L74 62 L40 70 L20 60Z',
  'M4 52 L58 42 L97 50 L60 58 L24 60Z',
  'M22 30 L58 24 L80 52 L66 76 L42 64Z',
];
const CHIP_SIZE = 32;
const drawChips = async (path: string, [light, middle, dark]: TLook['wood']): Promise<void> => {
  const chips = CHIPS.map(async (chip, index) => ({
    input: await paint(
      {
        body: `<path d="${chip}" fill="${middle}"/><path d="${chip}" fill="${light}" transform="translate(4 -3) scale(0.9 0.7)"/>
          <path d="M20 54 L76 42 M34 60 L62 54" stroke="${dark}" stroke-width="3" opacity="0.8"/>
          <path d="${chip}" fill="none" stroke="${EDGE}" stroke-width="6" stroke-linejoin="round"/>`,
      },
      CHIP_SIZE,
    ),
    left: index * CHIP_SIZE,
    top: 0,
  }));
  await write(path, CHIP_SIZE * CHIPS.length, CHIP_SIZE, await Promise.all(chips));
};

const SMOKE = 'hammer_explosion_tex_01_04';
const WIND = 'paper_explosion_tex_01';
/**
 * It does not explode: it whirls where it lands, with wind around it, and chips of it fly off. The special
 * one loses feathers too. `missile` is the picture of what lands.
 */
const drawLanding = async (
  output: string,
  weapon: string,
  {
    wings,
    missile,
    size,
    wood,
  }: {
    /** Only of the special one. */
    wings?: TWings;
    missile: string;
    size: number;
    wood: TLook['wood'];
  },
): Promise<void> => {
  const folder = join(output, 'weapons', weapon, 'shot');
  await copyFile(join(output, `weapons/paper/shot/${WIND}.webp`), join(folder, `${WIND}.webp`));
  await drawChips(join(folder, 'chips.webp'), wood);
  const burst = { interval: 40, end: 70, angles: [-115, 115] as [number, number] };
  const chips = (width: number, count: number, speed: number) =>
    sprite(
      'chips',
      width,
      {
        turn: [
          [0, 0],
          [1200, speed * 4],
        ],
      },
      {
        frames: [],
        frameWidth: 0.25,
        emitter: emit({
          ...burst,
          count,
          life: 800,
          extraLife: 300,
          area: { left: 12, right: 12, top: 6, bottom: 6 },
          velocity: [0, -speed],
          gravity: [0, 620],
          speedSpread: 0.4,
          randomFrames: 4,
        }),
      },
    );
  const whirl = (width: number, turn: number, start: number) =>
    sprite(
      WIND,
      width,
      {
        fade: [
          [0, 0.9],
          [220, 0.8],
          [520, 0],
        ],
        scale: [
          [0, 0.4],
          [520, 1.5],
        ],
        turn: [
          [0, start],
          [520, start + turn],
        ],
      },
      { frameWidth: 0.25 },
    );
  const scene: TMapSprite[] = [
    sprite(
      SMOKE,
      64,
      {
        fade: [[0, 0.6]],
        scale: [
          [0, 0.5],
          [700, 1.2],
        ],
      },
      {
        emitter: emit({
          interval: 50,
          count: 5,
          life: 600,
          velocity: [0, -70],
          fadeOut: 450,
          end: 90,
        }),
      },
    ),
    // Around it from three sides, so that they make a ring.
    ...[0, 120, 240].map((start) => whirl(size * 1.7, 900, start)),
    sprite(missile, size, {
      fade: [
        [0, 1],
        [260, 1],
        [420, 0],
      ],
      scale: [
        [0, 1],
        [420, 0.75],
      ],
      turn: [
        [0, 0],
        [420, 900],
      ],
    }),
    chips(20, 5, 260),
    chips(12, 7, 340),
  ];
  if (wings) {
    const feather = `${drawFade(wings.fade)}${drawFeather([10, 50], 0, 80, 16, 'url(#feather)', wings.shade)}`;
    await write(join(folder, 'feather.webp'), 64, 64, [
      { input: await paint({ body: '', clean: feather }, 64), left: 0, top: 0 },
    ]);
    const feathers = sprite(
      'feather',
      38,
      {
        turn: [
          [0, 0],
          [700, 200],
          [1500, 140],
        ],
      },
      {
        // Light: they hardly fall.
        emitter: emit({
          ...burst,
          count: 5,
          life: 1100,
          extraLife: 300,
          angles: [-180, 180],
          velocity: [0, -120],
          gravity: [0, 60],
          speedSpread: 0.3,
          fadeOut: 500,
        }),
      },
    );
    scene.push(feathers);
  }
  await writeFile(join(folder, `explosion${wings ? '-special' : ''}.json`), JSON.stringify(scene));
};

/** How a form of it looks, by its name. */
const FORMS = {
  boomerang: {
    plain: PLAIN,
    power: POWER,
    special: SPECIAL,
    wood: WOOD.wood,
    powerWood: IRON.wood,
    wings: PINK,
    light: '#ffc4f4',
  },
  boomerang2: {
    plain: BLADED,
    power: BLADED_POWER,
    special: PEACOCK_SPECIAL,
    wood: JADE.wood,
    powerWood: BLOOD_JADE.wood,
    wings: PEACOCK,
    light: '#8affd8',
  },
};

/** After the weapons of the original. `output` is the folder of all assets. */
export const drawBoomerang = async (output: string): Promise<void> => {
  const weapons = join(output, 'weapons');
  const folder = join(weapons, 'boomerang');
  await cp(join(weapons, 'hammer'), folder, { recursive: true });
  for (const [form, look] of Object.entries(FORMS)) {
    const [shot, powerShot] = [form, `${form}-power`].map((name) => join(weapons, name, 'shot'));
    if (!shot || !powerShot) continue;
    await cp(join(weapons, 'hammer/shot'), shot, { recursive: true });
    await cp(join(weapons, 'hammer-power/shot'), powerShot, { recursive: true });
    const [missile, special] = ['boomerang_missile', 'boomerang_missile-special'] as const;
    await drawMissile(shot, '', missile, look.plain, 56, 250);
    await drawMissile(shot, '-special', special, look.special, 88, 250);
    await drawMissile(powerShot, '', missile, look.power, 60, 250);
    const { wood, powerWood, wings } = look;
    await drawLanding(output, form, { missile, size: 56, wood });
    await drawLanding(output, form, { wings, missile: special, size: 88, wood });
    await drawLanding(output, `${form}-power`, { missile, size: 60, wood: powerWood });
    const icon = await outline(await paint(look.special, 78, 45), 1, 0.7);
    await write(join(weapons, form, 'icon.webp'), 128, 128, [{ input: icon, left: 24, top: 26 }]);
  }
  await drawBonus(join(output, 'effects/boomerang'));

  await writeName(folder, 'Boomerang', 11);
  await drawButton(join(folder, 'special-button.webp'), SPECIAL, 45);
  await drawSeals(weapons, folder, 'hammer', BOOMERANG_EMBLEM);
  await mkdir(join(output, 'ui'), { recursive: true });
  // Estimates, from how its numbers compare with the other weapons'.
  await drawRating(join(output, 'ui/gauge-boomerang.webp'), [2, 4, 3.5, 3.5, 4.5, 3]);
  console.log('weapon boomerang');
};

/** In the hands of its owner. After the hammer; its parts keep the names of its textures. */
export const drawHeldBoomerang = async (output: string): Promise<void> => {
  for (const [form, look] of Object.entries(FORMS)) {
    const folder = join(output, 'outfits', form);
    await cp(join(output, 'outfits', form.replace('boomerang', 'hammer')), folder, {
      recursive: true,
    });
    const draw = async (
      name: string,
      height: number,
      drawing: TDrawing,
      left: number,
      size: number,
    ) =>
      write(join(folder, `weapon_${name}.webp`), 128, height, [
        { input: await paint(drawing, size, 45), left, top: 4 },
      ]);
    await draw('s_hammer', 64, look.plain, 13, 58);
    await draw('hammer_thing_01', 64, look.plain, 7, 58);
    await draw('hammer_thing_02', 128, look.special, 4, 80);
    await draw('hammer_thing_02_sp', 128, drawSpecialLight(look.light), 4, 80);
  }
  const better = join(output, 'outfits/boomerang2');
  const held = join(better, 'weapon_s_hammer.webp');
  // The first is a light on the middle of it only.
  await drawHalo(
    held,
    join(better, 'weapon_s_hammer_effect.webp'),
    [34, -69, 98, -9],
    [32, -73, 98, -9],
    [40, 150, 110],
  );
  await drawHalo(
    held,
    join(better, 'weapon_s_hammer_effect_01.webp'),
    [34, -69, 124, -5],
    [22, -80, 136, 6],
    [150, 255, 215],
  );
};
