import type { TMapScene } from '@taan/game';
import sharp from 'sharp';
import { expect, it } from 'vitest';

import { drawMapPicture } from '../src/map-picture';

it('draws a repeated and mirrored texture over the whole layer', async () => {
  const scene: TMapScene = {
    id: 'test',
    width: 2048,
    height: 1536,
    spawns: [],
    layers: [
      {
        depth: 1,
        width: 1024,
        height: 768,
        sprites: [
          {
            name: '',
            texture: 'Half',
            blendMode: 'normal',
            rect: { x: 0, y: 0, width: 1024, height: 768 },
            frames: [{ at: 0, x: 0, y: 0 }],
            frameWidth: 2,
            frameHeight: 1,
            isFlippedX: true,
            isFlippedY: false,
            duration: 0,
            transform: [1, 0, 0, 1, 0, 0],
          },
        ],
      },
    ],
  };
  // Red, then blue.
  const pixels = Buffer.from([255, 0, 0, 255, 0, 0, 255, 255]);
  const textures = new Map([['half', { width: 2, height: 1, pixels }]]);
  const size = { width: 256, height: 96 };
  const picture = await drawMapPicture(scene, textures, { x: 500, y: 500, top: 100 }, size);
  const { data, info } = await sharp(picture).raw().toBuffer({ resolveWithObject: true });
  expect(info).toMatchObject(size);
  const isRed = [32, 96, 160, 224].map((x) => {
    const at = (48 * info.width + x) * info.channels;
    return (data[at] ?? 0) > (data[at + 2] ?? 0);
  });
  // Mirrored: blue comes first.
  expect(isRed).toEqual([false, true, false, true]);
});
