import { decodeSpriteImage } from '@taan/game';
import { expect, it } from 'vitest';

const uint32 = (...values: number[]) => Buffer.from(Uint32Array.from(values).buffer);

const layer = (kind: number, slot: number, runs: number[], pixels: number[]): Buffer =>
  Buffer.concat([
    Buffer.from([kind, 1, slot]),
    uint32(3, 1, runs.length),
    Buffer.from(runs),
    uint32(pixels.length),
    Buffer.from(pixels),
  ]);

it('stacks a dyed layer on a colored one, and leaves the rest transparent', () => {
  const dye = Buffer.alloc(1024);
  dye.set([200, 100, 50, 255], 7 * 4);
  const image = Buffer.concat([
    Buffer.from('aa475e042c1a0000', 'hex'),
    uint32(3, 1, 2),
    layer(1, 0, [0, 2], [30, 20, 10, 255, 30, 20, 10, 255]),
    layer(2, 1, [1, 0, 0, 1], [7, 255]),
  ]);

  const { width, height, pixels } = decodeSpriteImage(image, [Buffer.alloc(1024), dye]);

  expect([width, height]).toEqual([3, 1]);
  expect([...pixels]).toEqual([10, 20, 30, 255, 200, 100, 50, 255, 0, 0, 0, 0]);
});
