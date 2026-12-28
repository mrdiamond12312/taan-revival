import { createOggEncoder } from 'wasm-media-encoders';

/** Of 10. Every sample keeps its place, so that a sound still starts and loops on time. */
const QUALITY = 5;
const SAMPLE_SIZE = 2;

/** Makes a wave file of 16 bits some ten times smaller, as Ogg Vorbis. */
export const compressSound = async (wave: Buffer): Promise<Buffer> => {
  let channels = 0;
  let sampleRate = 0;
  let data: Buffer | undefined;
  for (let at = 12; at + 8 <= wave.length;) {
    const name = wave.toString('latin1', at, at + 4);
    const size = wave.readUInt32LE(at + 4);
    const body = wave.subarray(at + 8, at + 8 + size);
    if (name === 'fmt ') {
      if (body.readUInt16LE(0) !== 1 || body.readUInt16LE(14) !== 8 * SAMPLE_SIZE) {
        throw new Error('Not a wave file of 16 bits');
      }
      channels = body.readUInt16LE(2);
      sampleRate = body.readUInt32LE(4);
    }
    if (name === 'data') data = body;
    at += 8 + size + (size % 2);
  }
  if (!data || (channels !== 1 && channels !== 2)) throw new Error('Not a wave file');

  const samples = data;
  const count = Math.floor(samples.length / SAMPLE_SIZE / channels);
  const sides = Array.from({ length: channels }, (_, side) =>
    Float32Array.from(
      { length: count },
      (_value, index) => samples.readInt16LE((index * channels + side) * SAMPLE_SIZE) / 32768,
    ),
  );
  const encoder = await createOggEncoder();
  encoder.configure({ channels: channels === 1 ? 1 : 2, sampleRate, vbrQuality: QUALITY });
  // What it returns is only valid until the next call.
  const parts: Buffer[] = [];
  const STEP = 65_536;
  for (let at = 0; at < count; at += STEP) {
    const step = sides.map((side) => side.subarray(at, at + STEP));
    parts.push(Buffer.from(encoder.encode(step)));
  }
  parts.push(Buffer.from(encoder.finalize()));
  return Buffer.concat(parts);
};
