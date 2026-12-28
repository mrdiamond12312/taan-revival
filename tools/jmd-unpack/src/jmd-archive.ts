import { inflateSync } from 'node:zlib';

/*
 * The client's .jmd archives. Format and keys from JMDReader (GPL-3.0),
 * https://github.com/xpoi5010/JMDReader
 */

const HEADER_OFFSET = 0x80;
const HEADER_SIZE = 0x80;
const BLOCK_TABLE_OFFSET = 0x100;
const BLOCK_INFO_SIZE = 0x20;
const BLOCK_ALIGNMENT = 0x100;
const HEADER_MAGIC = 0xd24e8143;
const ROOT_FOLDER = 0xffffffff;

const COMPRESSED = 0x2;
const ENCRYPTED = 0x5;
const PARTIALLY_ENCRYPTED = 0x4;

type TBlock = { offset: number; size: number; property: number };

/** Adler-32 that starts from 0 instead of the usual 1. */
export const adler32 = (bytes: Buffer): number => {
  let a = 0;
  let b = 0;
  for (const byte of bytes) {
    a = (a + byte) % 65521;
    b = (b + a) % 65521;
  }
  return ((b << 16) | a) >>> 0;
};

export const applyKey = (bytes: Buffer, key: number): Buffer => {
  const keystream = Buffer.alloc(64);
  let word = (key ^ 0x8473fbc1) >>> 0;
  for (let offset = 0; offset < keystream.length; offset += 4) {
    keystream.writeUInt32LE(word, offset);
    word = (word - 0x7b8c043f) >>> 0;
  }
  const result = Buffer.from(bytes);
  // A plain loop: archives are megabytes, and a callback per byte is several times slower.
  for (let index = 0; index < result.length; index++) {
    result[index] = (result[index] ?? 0) ^ (keystream[index & 63] ?? 0);
  }
  return result;
};

const utf16 = (text: string): Buffer => Buffer.from(text, 'utf16le');

/** Reads every file of an archive, by its path inside it. `name` is the archive's file name without `.jmd`: it is part of the key. */
export const readJmdArchive = (archive: Buffer, name: string): Map<string, Buffer> => {
  const archiveKey = (adler32(utf16(name)) + 0x3de90dc3) >>> 0;
  const header = applyKey(archive.subarray(HEADER_OFFSET, HEADER_OFFSET + HEADER_SIZE), archiveKey);
  if (
    header.readUInt32LE(0) !== adler32(header.subarray(4)) ||
    header.readUInt32LE(48) !== HEADER_MAGIC
  ) {
    throw new Error(`${name}.jmd is damaged, or was renamed`);
  }

  const blocks = new Map<number, TBlock>();
  const blockKey = header.subarray(16, 48);
  for (let index = 0; index < header.readUInt32LE(8); index++) {
    const start = BLOCK_TABLE_OFFSET + index * BLOCK_INFO_SIZE;
    const info = Buffer.from(
      archive
        .subarray(start, start + BLOCK_INFO_SIZE)
        .map((byte, position) => byte ^ blockKey.readUInt8(position)),
    );
    blocks.set(info.readUInt32LE(0), {
      offset: info.readUInt32LE(4) * BLOCK_ALIGNMENT,
      size: info.readUInt32LE(8),
      property: info.readUInt32LE(16),
    });
  }

  const readBlock = (id: number, key: number): Buffer => {
    const block = blocks.get(id);
    if (!block) throw new Error(`${name}.jmd has no block ${id}`);

    let bytes = archive.subarray(block.offset, block.offset + block.size);
    if (block.property & COMPRESSED) bytes = inflateSync(bytes);
    if (block.property & ENCRYPTED) bytes = applyKey(bytes, key);

    const rest = block.property === PARTIALLY_ENCRYPTED ? blocks.get(id + 1) : undefined;
    return rest
      ? Buffer.concat([bytes, archive.subarray(rest.offset, rest.offset + rest.size)])
      : bytes;
  };

  const files = new Map<string, Buffer>();
  const folders = [{ id: ROOT_FOLDER, path: '' }];
  for (const folder of folders) {
    const listing = readBlock(folder.id, (archiveKey - 0x41014ebf) >>> 0);
    let position = 0;
    const readUInt32 = (): number => {
      position += 4;
      return listing.readUInt32LE(position - 4);
    };
    const readText = (): string => {
      const start = position;
      while (listing.readUInt16LE(position) !== 0) position += 2;
      position += 2;
      return listing.toString('utf16le', start, position - 2);
    };

    for (let remaining = readUInt32(); remaining > 0; remaining--) {
      const path = `${folder.path}${readText()}/`;
      folders.push({ id: readUInt32(), path });
    }
    for (let remaining = readUInt32(); remaining > 0; remaining--) {
      const fileName = readText();
      const extension = readUInt32();
      position += 4;
      const id = readUInt32();
      position += 4;
      const key = (adler32(utf16(fileName)) + extension + archiveKey - 0x7e2af33d) >>> 0;
      const suffix = Buffer.from(Uint32Array.of(extension).buffer).toString('latin1');
      files.set(`${folder.path}${fileName}.${suffix.replaceAll('\0', '')}`, readBlock(id, key));
    }
  }
  return files;
};
