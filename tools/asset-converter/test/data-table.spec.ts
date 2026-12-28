import { deflateSync } from 'node:zlib';

import { expect, it } from 'vitest';

import { readTexts } from '../src/data-table';
import { adler32, applyKey } from '../src/jmd-archive';

const uint32 = (...values: number[]) => Buffer.from(Uint32Array.from(values).buffer);
const text = (value: string) =>
  Buffer.concat([uint32(value.length), Buffer.from(value, 'utf16le')]);

const build = (texts: string[]): Buffer => {
  const records = Buffer.concat([uint32(0x27aa, texts.length / 2), ...texts.map(text)]);
  const key = 0x1234;
  const payload = applyKey(deflateSync(records), key);
  const head = Buffer.concat([Buffer.from([0x53, 3]), uint32(adler32(records), key)]);
  const body = Buffer.concat([head, uint32(records.length), payload]);
  return Buffer.concat([uint32(body.length), body]);
};

it('reads the texts of a table', () => {
  const file = build(['stWpBow', 'Tên(Bow)', 'wrTeam', 'Đội']);
  expect([...readTexts(file)]).toEqual([
    ['stWpBow', 'Tên(Bow)'],
    ['wrTeam', 'Đội'],
  ]);
});

it('refuses a damaged table', () => {
  const file = build(['a', 'b']);
  file.writeUInt32LE(1, 6);
  expect(() => readTexts(file)).toThrow('damaged');
  expect(() => readTexts(file.subarray(1))).toThrow('Not a table');
});
