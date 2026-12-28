/*
 * The client's .0i images: a 12 byte header, width, height and a stack of layers. A layer has
 * a mask of (transparent, opaque) run lengths, then the opaque pixels alone, either BGRA or
 * (shade, alpha) pairs. A shade is looked up in the palette of the layer's dye slot, so one
 * file can be worn in any color.
 */

const IMAGE_MAGIC = 0x045e47aa;
const HEADER_SIZE = 20;
const LAYER_HEADER_SIZE = 15;

const COLOR_LAYER = 1;
const SHADE_LAYER = 2;

/** 256 RGBA colors, one per shade. */
export type TPalette = Uint8Array;

/** Slot 0 is the skin, the others are the dyes of the item. */
export type TPalettes = readonly TPalette[];

/** Puts a color, not premultiplied, over the pixel at `at`. */
const blendOver = (
  pixels: Uint8Array,
  at: number,
  [red, green, blue, alpha]: readonly [number, number, number, number],
): void => {
  const below = ((pixels[at + 3] ?? 0) * (255 - alpha)) / 255;
  const total = alpha + below;
  if (total === 0) return;
  const mix = (channel: number, offset: number) =>
    Math.round((channel * alpha + (pixels[at + offset] ?? 0) * below) / total);
  pixels.set([mix(red, 0), mix(green, 1), mix(blue, 2), Math.round(total)], at);
};

export const decodeSpriteImage = (
  file: Uint8Array,
  palettes: TPalettes,
): { width: number; height: number; pixels: Uint8Array<ArrayBuffer> } => {
  const view = new DataView(file.buffer, file.byteOffset, file.byteLength);
  if (view.getUint32(0, true) !== IMAGE_MAGIC) throw new Error('Not a .0i image');
  const width = view.getUint32(8, true);
  const height = view.getUint32(12, true);
  const pixels = new Uint8Array(width * height * 4);

  let at = HEADER_SIZE;
  for (let layer = view.getUint32(16, true); layer > 0; layer--) {
    const kind = view.getUint8(at);
    const slot = view.getUint8(at + 2);
    if (kind !== COLOR_LAYER && kind !== SHADE_LAYER) throw new Error(`Unknown layer ${kind}`);
    const palette = palettes[slot] ?? palettes[0];
    if (kind === SHADE_LAYER && !palette) throw new Error(`No palette for slot ${slot}`);

    const maskAt = at + LAYER_HEADER_SIZE;
    const maskEnd = maskAt + view.getUint32(maskAt - 4, true);
    let source = maskEnd + 4;
    at = source + view.getUint32(maskEnd, true);

    let target = 0;
    for (let run = maskAt; run < maskEnd; run += 2) {
      target += view.getUint8(run) * 4;
      for (let count = view.getUint8(run + 1); count > 0; count--, target += 4) {
        if (kind === COLOR_LAYER) {
          const [blue = 0, green = 0, red = 0, alpha = 0] = file.subarray(source, source + 4);
          blendOver(pixels, target, [red, green, blue, alpha]);
          source += 4;
        } else {
          const [shade = 0, alpha = 0] = file.subarray(source, source + 2);
          const [red = 0, green = 0, blue = 0] = palette?.subarray(shade * 4) ?? [];
          blendOver(pixels, target, [red, green, blue, alpha]);
          source += 2;
        }
      }
    }
  }
  return { width, height, pixels };
};
