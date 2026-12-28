import { multiply, translation, type TQuad } from '@taan/game';

import type { TImage } from './dds-image';

export type TTextures = ReadonlyMap<string, TImage>;

const drawQuad = (canvas: Float32Array, size: number, quad: TQuad, textures: TTextures): void => {
  const { alpha, additive } = quad;
  const texture = textures.get(quad.texture);
  const [left = 0, top = 0, right = 0, bottom = 0] = quad.rect;
  if (!texture) return;

  const [u0 = 0, v0 = 0, u1 = 1, v1 = 1] = quad.uv;
  const cell = [u0 * texture.width, v0 * texture.height, u1 * texture.width, v1 * texture.height];
  const [cellLeft = 0, cellTop = 0, cellRight = 0, cellBottom = 0] = cell.map(Math.round);

  const [a, b, c, d, x, y] = multiply(translation(size / 2, size / 2), quad.matrix);
  const determinant = a * d - b * c;
  if (Math.abs(determinant) < 1e-6) return;

  const corners = [
    [left, top],
    [right, top],
    [left, bottom],
    [right, bottom],
  ].map(([cornerX = 0, cornerY = 0]) => [
    a * cornerX + c * cornerY + x,
    b * cornerX + d * cornerY + y,
  ]);
  const xs = corners.map(([cornerX = 0]) => cornerX);
  const ys = corners.map(([, cornerY = 0]) => cornerY);

  for (
    let py = Math.max(0, Math.floor(Math.min(...ys)));
    py < Math.min(size, Math.max(...ys));
    py++
  ) {
    for (
      let px = Math.max(0, Math.floor(Math.min(...xs)));
      px < Math.min(size, Math.max(...xs));
      px++
    ) {
      const dx = px + 0.5 - x;
      const dy = py + 0.5 - y;
      const localX = (d * dx - c * dy) / determinant;
      const localY = (a * dy - b * dx) / determinant;
      if (localX < left || localX > right || localY < top || localY > bottom) continue;

      const u = cellLeft + ((localX - left) / (right - left)) * (cellRight - cellLeft) - 0.5;
      const v = cellTop + ((localY - top) / (bottom - top)) * (cellBottom - cellTop) - 0.5;
      const column = Math.floor(u);
      const row = Math.floor(v);
      let red = 0;
      let green = 0;
      let blue = 0;
      let cover = 0;
      // Plain numbers and loops: this runs for every pixel of every particle.
      for (
        let texelY = Math.max(row, cellTop);
        texelY <= row + 1 && texelY < cellBottom;
        texelY++
      ) {
        for (
          let texelX = Math.max(column, cellLeft);
          texelX <= column + 1 && texelX < cellRight;
          texelX++
        ) {
          const from = (texelY * texture.width + texelX) * 4;
          const weight = (1 - Math.abs(u - texelX)) * (1 - Math.abs(v - texelY));
          const opacity = ((texture.pixels[from + 3] ?? 0) / 255) * weight * alpha;
          red += (texture.pixels[from] ?? 0) * opacity;
          green += (texture.pixels[from + 1] ?? 0) * opacity;
          blue += (texture.pixels[from + 2] ?? 0) * opacity;
          cover += opacity;
        }
      }
      if (cover === 0) continue;

      // Added light has no opacity of its own: the brightest channel stands in for it.
      if (additive) cover = Math.max(red, green, blue) / 255;
      const kept = additive ? 1 : 1 - cover;
      const at = (py * size + px) * 4;
      canvas[at] = (canvas[at] ?? 0) * kept + red;
      canvas[at + 1] = (canvas[at + 1] ?? 0) * kept + green;
      canvas[at + 2] = (canvas[at + 2] ?? 0) * kept + blue;
      canvas[at + 3] = (canvas[at + 3] ?? 0) * (1 - cover) + cover;
    }
  }
};

/** Draws the furthest first on a square picture whose center is the origin of the scene. */
export const renderQuads = (quads: readonly TQuad[], size: number, textures: TTextures): TImage => {
  const canvas = new Float32Array(size * size * 4);
  for (const quad of [...quads].sort((one, other) => other.depth - one.depth)) {
    drawQuad(canvas, size, quad, textures);
  }
  const pixels = Buffer.alloc(canvas.length);
  for (let at = 0; at < canvas.length; at += 4) {
    const alpha = Math.min(1, canvas[at + 3] ?? 0);
    if (alpha < 1 / 255) continue;
    for (let channel = 0; channel < 3; channel++) {
      pixels[at + channel] = Math.min(255, Math.round((canvas[at + channel] ?? 0) / alpha));
    }
    pixels[at + 3] = Math.round(alpha * 255);
  }
  return { width: size, height: size, pixels };
};
