import { expect, it } from 'vitest';

import { adler32, applyKey, readJmdArchive } from '../src/jmd-archive';

const NAME = 'sample';
const utf16 = (text: string) => Buffer.from(text, 'utf16le');
const uint32 = (...values: number[]) => Buffer.from(Uint32Array.from(values).buffer);

/** An archive of one file, `folder/hello.txt`, laid out as the client writes them. */
const buildArchive = (contents: Buffer): Buffer => {
  const archiveKey = (adler32(utf16(NAME)) + 0x3de90dc3) >>> 0;
  const folderKey = (archiveKey - 0x41014ebf) >>> 0;
  const extension = Buffer.from('txt\0').readUInt32LE();
  const fileKey = (adler32(utf16('hello')) + extension + archiveKey - 0x7e2af33d) >>> 0;

  const root = Buffer.concat([uint32(1), utf16('folder\0'), uint32(7, 0)]);
  const folder = Buffer.concat([
    uint32(0, 1),
    utf16('hello\0'),
    uint32(extension, 0, 9, contents.length),
  ]);
  const blocks = [
    { id: 0xffffffff, bytes: applyKey(root, folderKey) },
    { id: 7, bytes: applyKey(folder, folderKey) },
    { id: 9, bytes: applyKey(contents, fileKey) },
  ];

  const archive = Buffer.alloc(0x200 + blocks.length * 0x100);
  const header = Buffer.alloc(0x80);
  header.writeUInt32LE(blocks.length, 8);
  header.writeUInt32LE(0xd24e8143, 48);
  header.writeUInt32LE(adler32(header.subarray(4)), 0);
  applyKey(header, archiveKey).copy(archive, 0x80);
  blocks.forEach(({ id, bytes }, index) => {
    uint32(id, 2 + index, bytes.length, bytes.length, 5).copy(archive, 0x100 + index * 0x20);
    bytes.copy(archive, 0x200 + index * 0x100);
  });
  return archive;
};

it('reads a file out of a nested folder', () => {
  const files = readJmdArchive(buildArchive(Buffer.from('hi there')), NAME);

  expect([...files].map(([path, bytes]) => [path, bytes.toString()])).toEqual([
    ['folder/hello.txt', 'hi there'],
  ]);
});

it('refuses an archive that was renamed', () => {
  expect(() => readJmdArchive(buildArchive(Buffer.from('hi')), 'other')).toThrow('renamed');
});
