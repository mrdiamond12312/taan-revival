import { deflateSync } from 'node:zlib';

import { expect, it } from 'vitest';

import { readDataTable } from '../src/data-table';
import { adler32, applyKey } from '../src/jmd-archive';

const uint32 = (...values: number[]) => Buffer.from(Uint32Array.from(values).buffer);

const build = (records: Buffer): Buffer => {
  const key = 0x1234;
  const payload = applyKey(deflateSync(records), key);
  const head = Buffer.concat([Buffer.from([0x53, 3]), uint32(adler32(records), key)]);
  const body = Buffer.concat([head, uint32(records.length), payload]);
  return Buffer.concat([uint32(body.length), body]);
};

it('unwraps the records of a table', () => {
  expect(readDataTable(build(Buffer.from('records'))).toString()).toBe('records');
});

it('refuses a damaged table', () => {
  const file = build(Buffer.from('records'));
  file.writeUInt32LE(1, 6);
  expect(() => readDataTable(file)).toThrow('damaged');
  expect(() => readDataTable(file.subarray(1))).toThrow('Not a table');
});
