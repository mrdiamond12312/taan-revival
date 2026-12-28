/*
 * The client's interface files: a button is a column of pictures, a "valdigit" a row of digits.
 * Some are followed by leftover bytes, so they are searched rather than parsed as XML.
 */

/** The order of the rows of every converted button. */
const STATES = ['normal', 'mouseover', 'pressed', 'disabled'] as const;

export type TButtonLayout = {
  /** The picture's name, in small letters like the names in the archives. */
  texture: string;
  left: number;
  width: number;
  height: number;
  rows: number[];
};
export type TGlyph = { character: string; left: number; right: number };
export type TDigitLayout = { top: number; bottom: number; glyphs: TGlyph[] };

const readTag = (xml: string, tag: string): string => {
  const match = new RegExp(`<${tag} [^>]*>`).exec(xml);
  if (!match) throw new Error(`No <${tag}>`);
  return match[0];
};

const readNumbers = (tag: string, name: string): number[] => {
  const match = new RegExp(` ?\\b${name}='([^']*)'`).exec(tag);
  if (!match?.[1]) throw new Error(`No ${name} in ${tag}`);
  return match[1].split(' ').map(Number);
};

/** Which picture of the column each state shows. */
export const parseButton = (xml: string): TButtonLayout => {
  const arrange = readTag(xml, 'arrange');
  const [left = 0] = readNumbers(arrange, 'x');
  const [width = 0] = readNumbers(arrange, 'width');
  const [height = 0] = readNumbers(arrange, 'height');
  const texture = /name='([^']*)'/.exec(readTag(xml, 'tex'))?.[1] ?? '';
  return {
    texture: texture.toLowerCase(),
    left,
    width,
    height,
    rows: STATES.map((state) => readNumbers(readTag(xml, state), 'ani')[0] ?? 0),
  };
};

export const parseDigits = (xml: string): TDigitLayout => {
  // The map spans lines, and its text may be any character.
  const map = readTag(xml.replaceAll(/\s+/g, ' '), 'map');
  const text = /str='([^']*)'/.exec(map)?.[1] ?? '';
  const [top = 0, bottom = 0] = readNumbers(map, 'v');
  const glyphs = Array.from(text, (character, index) => {
    const [left = 0, right = 0] = readNumbers(map, `u${index}`);
    return { character, left, right };
  });
  return { top, bottom, glyphs };
};
