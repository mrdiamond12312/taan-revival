import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import type { TMapSprite } from '@taan/game';
import sharp from 'sharp';

import { EDGE, emit, sprite } from './paint';

/** What is drawn in a square of 100, with room to turn. */
export const SQUARE = '-6 -6 112 112';
type TColors = [inner: string, middle: string, outer: string];

export const picture = (
  width: number,
  height: number,
  content: string,
  box = `0 0 ${width} ${height}`,
) =>
  sharp(
    Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="${box}">${content}</svg>`,
    ),
  );

/** Thin cuts through the air, in a square of 100. */
const drawSlash = ([inner, middle]: TColors) =>
  [0, 74, 151, 208, 285]
    .map((turn, index) => {
      const radius = 30 + (index % 3) * 8;
      return `<path d="M${50 - radius} 50 A${radius} ${radius} 0 0 1 ${50 + radius * 0.5} ${50 - radius * 0.866} A${radius * 1.12} ${radius * 1.12} 0 0 0 ${50 - radius} 50Z" fill="${index % 2 ? middle : inner}" transform="rotate(${turn} 50 50)"/>`;
    })
    .join('');

export const drawSpark = ([inner, middle]: TColors) =>
  `<path d="M50 0 C53 40 60 47 100 50 C60 53 53 60 50 100 C47 60 40 53 0 50 C40 47 47 40 50 0Z" fill="${middle}"/><circle cx="50" cy="50" r="11" fill="${inner}"/>`;

export const drawFlash = ([inner, middle]: TColors) =>
  `<path d="M50 0 L57 40 L85 15 L62 45 L100 50 L62 56 L85 85 L56 61 L50 100 L43 61 L15 85 L38 56 L0 50 L38 45 L15 15 L43 40Z" fill="${middle}"/>
   <circle cx="50" cy="50" r="17" fill="${inner}"/>`;

/** What tells that a boomerang has turned, and that it then hit: `effects/boomerang`. */
export const drawBonus = async (folder: string): Promise<void> => {
  await mkdir(folder, { recursive: true });
  const colors: TColors = ['#ffffff', '#ffe14a', '#ff9d1c'];
  const textures: [name: string, size: number, content: string][] = [
    ['bonus_slash', 256, drawSlash(colors)],
    ['bonus_flash', 256, drawFlash(colors)],
    ['bonus_spark', 64, drawSpark(colors)],
  ];
  for (const [name, size, content] of textures) {
    await picture(size, size, content, SQUARE)
      .webp({ quality: 92 })
      .toFile(join(folder, `${name}.webp`));
  }
  const words = (rest: string) =>
    `<text x="90" y="33" text-anchor="middle" font-family="Arial Black, Arial" font-weight="900" font-size="22" stroke-linejoin="round" ${rest}>BOOMERANG!</text>`;
  await picture(
    180,
    45,
    `<defs><linearGradient id="fire" x1="0" y1="0" x2="0" y2="1"><stop offset="0.2" stop-color="#ffe45c"/><stop offset="0.8" stop-color="#ef7a1c"/></linearGradient></defs>
      ${words('fill="#fff6e0" stroke="#fff6e0" stroke-width="7" opacity="0.8"')}${words(`fill="${EDGE}" stroke="${EDGE}" stroke-width="4"`)}${words('fill="url(#fire)"')}`,
  )
    .webp({ quality: 95 })
    .toFile(join(folder, 'bonus_words.webp'));

  const light: Partial<TMapSprite> = { blendMode: 'add' };
  const sparks = (rest: Parameters<typeof emit>[0]) =>
    sprite(
      'bonus_spark',
      20,
      {
        fade: [[0, 1]],
        scale: [
          [0, 1],
          [600, 0.2],
        ],
        turn: [
          [0, 0],
          [600, 180],
        ],
      },
      {
        ...light,
        emitter: emit({
          gravity: [0, 60],
          area: { left: 10, right: 10, top: 5, bottom: 5 },
          speedSpread: 0.4,
          ...rest,
        }),
      },
    );
  const scenes: Record<string, TMapSprite[]> = {
    turned: [
      sprite(
        'bonus_slash',
        150,
        {
          fade: [
            [0, 1],
            [420, 0],
          ],
          scale: [
            [0, 0.3],
            [420, 1.1],
          ],
          turn: [
            [0, 0],
            [420, 540],
          ],
        },
        light,
      ),
      sprite(
        'bonus_flash',
        130,
        {
          fade: [
            [0, 1],
            [260, 0],
          ],
          scale: [
            [0, 0.3],
            [140, 1],
            [260, 0.6],
          ],
          turn: [
            [0, 0],
            [260, 40],
          ],
        },
        light,
      ),
      sparks({ count: 12, life: 450, extraLife: 100, velocity: [0, -190], fadeOut: 250, end: 40 }),
    ],
    // Without an end, for as long as it flies.
    sparkles: [
      sparks({
        interval: 25,
        count: 1,
        life: 450,
        extraLife: 150,
        velocity: [0, -30],
        fadeOut: 300,
        end: 0,
      }),
    ],
    hit: [
      sprite(
        'bonus_slash',
        200,
        {
          fade: [
            [0, 0.9],
            [380, 0],
          ],
          scale: [
            [0, 0.3],
            [380, 1],
          ],
          turn: [
            [0, 0],
            [380, 420],
          ],
        },
        light,
      ),
      sprite(
        'bonus_words',
        1,
        {
          fade: [
            [0, 1],
            [1000, 1],
            [1350, 0],
          ],
          scale: [
            [0, 0.2],
            [130, 1.25],
            [230, 0.95],
            [320, 1],
            [1350, 1.05],
          ],
          turn: [
            [0, -14],
            [130, -4],
          ],
        },
        { rect: { x: -100, y: -25, width: 200, height: 50 } },
      ),
    ],
  };
  for (const [name, scene] of Object.entries(scenes)) {
    await writeFile(join(folder, `${name}.json`), JSON.stringify(scene));
  }
};
