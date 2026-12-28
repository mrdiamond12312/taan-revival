import { expect, it } from 'vitest';

import { compressSound } from '../src/compress-sound';

const RATE = 22_050;
const makeWave = (count: number, channels: number): Buffer => {
  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.write('WAVEfmt ', 8);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(channels, 22);
  header.writeUInt32LE(RATE, 24);
  header.writeUInt16LE(16, 34);
  header.write('data', 36);
  header.writeUInt32LE(count * channels * 2, 40);
  const samples = Int16Array.from({ length: count * channels }, (_, index) =>
    Math.round(9000 * Math.sin(index / 9)),
  );
  return Buffer.concat([header, Buffer.from(samples.buffer)]);
};

it.each([1, 2])(
  'makes a sound of %i channels smaller, and no longer or shorter',
  async (channels) => {
    const count = 100_001;
    const wave = makeWave(count, channels);
    const file = await compressSound(wave);
    expect(file.length).toBeLessThan(wave.length / 4);
    // The last page says how many samples there are.
    const page = file.lastIndexOf('OggS');
    expect(Number(file.readBigInt64LE(page + 6))).toBe(count);
  },
);

it('refuses what is no wave file', async () => {
  await expect(compressSound(Buffer.alloc(100))).rejects.toThrow('Not a wave file');
});
