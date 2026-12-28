/** What the client says, by name: `data02.0m`. */
export const readTexts = (records: Buffer): Map<string, string> => {
  // Two bytes each for that a tree starts and for its number.
  let position = 4;
  const readUInt32 = (): number => {
    position += 4;
    return records.readUInt32LE(position - 4);
  };
  const readText = (): string => {
    const size = readUInt32() * 2;
    position += size;
    return records.toString('utf16le', position - size, position);
  };
  const texts = new Map<string, string>();
  for (let remaining = readUInt32(); remaining > 0; remaining--) texts.set(readText(), readText());
  return texts;
};
