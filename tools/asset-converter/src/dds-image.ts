const HEADER_SIZE = 128;
const BLOCK_SIZE = 16;

export type TImage = { width: number; height: number; pixels: Buffer };

const unpackRgb565 = (color: number): [number, number, number] => [
  Math.round((((color >> 11) & 31) * 255) / 31),
  Math.round((((color >> 5) & 63) * 255) / 63),
  Math.round(((color & 31) * 255) / 31),
];

/** Decodes the first mip level of a DXT3 texture, the only kind the maps use, to RGBA. */
export const decodeDds = (file: Buffer): TImage => {
  const format = file.toString('latin1', 84, 88);
  if (file.toString('latin1', 0, 4) !== 'DDS ' || format !== 'DXT3') {
    throw new Error(`Expected a DXT3 texture, found "${format}"`);
  }

  const height = file.readUInt32LE(12);
  const width = file.readUInt32LE(16);
  const pixels = Buffer.alloc(width * height * 4);
  let at = HEADER_SIZE;

  for (let blockY = 0; blockY < height; blockY += 4) {
    for (let blockX = 0; blockX < width; blockX += 4, at += BLOCK_SIZE) {
      const first = unpackRgb565(file.readUInt16LE(at + 8));
      const second = unpackRgb565(file.readUInt16LE(at + 10));
      const mix = (weight: number) =>
        first.map((channel, index) =>
          Math.round((channel * (3 - weight) + (second[index] ?? 0) * weight) / 3),
        );
      const palette = [first, second, mix(1), mix(2)];
      const colors = file.readUInt32LE(at + 12);

      for (let index = 0; index < 16; index++) {
        const x = blockX + (index & 3);
        const y = blockY + (index >> 2);
        if (x >= width || y >= height) continue;
        const alpha = (file.readUInt8(at + (index >> 1)) >> ((index & 1) * 4)) & 15;
        const color = palette[(colors >>> (index * 2)) & 3] ?? first;
        pixels.set([...color, alpha * 17], (y * width + x) * 4);
      }
    }
  }
  return { width, height, pixels };
};
