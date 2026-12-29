import { multiply, type TMapScene, type TMapSprite, type TMatrix, type TQuad } from '@taan/game';
import sharp from 'sharp';

import { renderQuads, type TTextures } from './scene-renderer';

const SCREEN = { width: 1024, height: 768 };

/** The corner of the original's screen on the map, and the first row of it that the picture shows. */
export type TMapView = { x: number; y: number; top: number };

/** As they stand at first. A texture that repeats becomes one quad for each time. */
const toQuads = (sprite: TMapSprite, left: number, top: number, depth: number): TQuad[] => {
  const { rect, frames, frameWidth, frameHeight, isFlippedX, isFlippedY } = sprite;
  const [frame = { x: 0, y: 0 }] = frames;
  const offset = sprite.move?.keys[0] ?? { x: 0, y: 0 };
  const [a, b, c, d, x, y] = sprite.transform;
  const place: TMatrix = [a, b, c, d, x + offset.x + left, y + offset.y + top];
  const columns = Math.max(1, Math.ceil(frameWidth));
  const width = frameWidth > 1 ? rect.width / frameWidth : rect.width;
  return Array.from({ length: columns }, (_, column): TQuad => {
    const start = rect.x + column * width;
    const end = Math.min(start + width, rect.x + rect.width);
    const shown = frameWidth > 1 ? (end - start) / width : frameWidth;
    // Mirrored around the middle of the whole sprite.
    const mirror: TMatrix = [
      isFlippedX ? -1 : 1,
      0,
      0,
      isFlippedY ? -1 : 1,
      isFlippedX ? 2 * rect.x + rect.width : 0,
      isFlippedY ? 2 * rect.y + rect.height : 0,
    ];
    return {
      texture: sprite.texture.toLowerCase(),
      additive: sprite.blendMode === 'add',
      depth,
      alpha: sprite.fade?.keys[0]?.value ?? 1,
      matrix: multiply(place, mirror),
      rect: [start, rect.y, end, rect.y + rect.height],
      uv: [frame.x % 1, frame.y % 1, (frame.x % 1) + shown, (frame.y % 1) + frameHeight],
    };
  });
};

/** A part of the map in a white frame, as on the original's own pictures of maps. */
export const drawMapPicture = async (
  scene: TMapScene,
  textures: TTextures,
  view: TMapView,
  { width, height }: { width: number; height: number },
): Promise<Buffer> => {
  // Layers scroll by their own size, as in the client's `getLayerPosition`.
  const quads = scene.layers.flatMap((layer) => {
    const left = (-view.x * (layer.width - SCREEN.width)) / (scene.width - SCREEN.width);
    const top = (-view.y * (layer.height - SCREEN.height)) / (scene.height - SCREEN.height);
    const half = SCREEN.width / 2;
    return layer.sprites
      .filter(({ emitter }) => !emitter)
      .flatMap((sprite) => toQuads(sprite, left - half, top - half, layer.depth));
  });
  const { pixels, ...size } = renderQuads(quads, SCREEN.width, textures);
  const shown = Math.round((SCREEN.width * height) / width);
  const small = await sharp(pixels, { raw: { ...size, channels: 4 } })
    .extract({ left: 0, top: view.top, width: SCREEN.width, height: shown })
    .resize(width, height)
    .png()
    .toBuffer();
  const box = `x="1" y="1" width="${width - 2}" height="${height - 2}" rx="4"`;
  const svg = (style: string) =>
    Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect ${box} ${style}/></svg>`,
    );
  return sharp(small)
    .composite([
      { input: svg('stroke="#fff" stroke-width="2"'), blend: 'dest-in' },
      { input: svg('fill="none" stroke="#fff" stroke-width="2"') },
    ])
    .webp({ quality: 92 })
    .toBuffer();
};
