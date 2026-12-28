import { expect, it } from 'vitest';

import { readTexts } from '../src/data-table';

const uint32 = (...values: number[]) => Buffer.from(Uint32Array.from(values).buffer);
const text = (value: string) =>
  Buffer.concat([uint32(value.length), Buffer.from(value, 'utf16le')]);

it('reads the texts of a table', () => {
  const texts = ['stWpBow', 'Tên(Bow)', 'wrTeam', 'Đội'];
  const records = Buffer.concat([uint32(0x27aa, texts.length / 2), ...texts.map(text)]);
  expect([...readTexts(records)]).toEqual([
    ['stWpBow', 'Tên(Bow)'],
    ['wrTeam', 'Đội'],
  ]);
});
