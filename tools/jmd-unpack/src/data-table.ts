import { inflateSync } from 'node:zlib';

import { adler32, applyKey } from './jmd-archive';

/*
 * The client's tables, `DataSub/data0<n>.0m`. Their layout is as the documentation of
 * https://github.com/ILPAL/opentaan-server tells it.
 */

const SIGNATURE = 0x53;
const COMPRESSED = 0x1;
const SCRAMBLED = 0x2;

/** Unwraps the records of a table. */
export const readDataTable = (file: Buffer): Buffer => {
  if (file.readUInt32LE(0) !== file.length - 4 || file.readUInt8(4) !== SIGNATURE) {
    throw new Error('Not a table of the client');
  }
  const flags = file.readUInt8(5);
  const checksum = file.readUInt32LE(6);
  let position = 10;
  const readUInt32 = (): number => {
    position += 4;
    return file.readUInt32LE(position - 4);
  };
  const key = flags & SCRAMBLED ? readUInt32() : undefined;
  // How large it is once inflated.
  if (flags & COMPRESSED) readUInt32();
  let records = file.subarray(position);
  if (key !== undefined) records = applyKey(records, key);
  if (flags & COMPRESSED) records = inflateSync(records);
  if (adler32(records) !== checksum) throw new Error('The table is damaged');
  return records;
};
