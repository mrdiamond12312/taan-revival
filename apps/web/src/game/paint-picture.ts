import { decodeSpriteImage } from '@taan/game';

import { getDyes, getUndyedPicture } from '@/services/art/api-services';

const loadPalettes = async () => {
  const dyes = await getDyes();
  return new Map(
    dyes.map(({ id, palette }) => [id, Uint8Array.from(atob(palette), (c) => c.charCodeAt(0))]),
  );
};
let palettes: ReturnType<typeof loadPalettes> | undefined;

/** The picture that is at `url` in its own colors, in others: first the skin, then its dyes. */
export const paintPicture = async (
  url: string,
  dyes: readonly number[],
): Promise<HTMLCanvasElement> => {
  palettes ??= loadPalettes().catch((error: unknown) => {
    palettes = undefined;
    throw error;
  });
  const [known, file] = await Promise.all([palettes, getUndyedPicture(url)]);
  const colors = dyes.map((id) => known.get(id) ?? new Uint8Array());
  const { width, height, pixels } = decodeSpriteImage(file, colors);
  const canvas = document.createElement('canvas');
  Object.assign(canvas, { width, height });
  canvas
    .getContext('2d')
    ?.putImageData(new ImageData(new Uint8ClampedArray(pixels.buffer), width, height), 0, 0);
  return canvas;
};
