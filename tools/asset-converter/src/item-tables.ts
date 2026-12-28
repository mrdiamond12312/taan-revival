import type { TAbilityRange, TBingoCard, TDye, TGoods } from '@taan/game';

import { readDataTable } from './data-table';

/*
 * What can be worn, from `DataSub/data00.0m`, what the shop asks for it, from `data01.0m`, and the
 * dyes, from `data04.0m`. Their layout is as the documentation of
 * https://github.com/ILPAL/opentaan-server tells it.
 */

const NEW_OBJECT = 0x47aa;
const KNOWN_OBJECT = 0x47bb;
const NEW_TREE = 0x27aa;

class RecordReader {
  position = 0;
  constructor(readonly records: Buffer) {}

  byte = () => this.records.readUInt8(this.skip(1));
  short = () => this.records.readUInt16LE(this.skip(2));
  int = () => this.records.readUInt32LE(this.skip(4));
  /** Without the noise of a number stored in only 32 bits. */
  float = () => Number(this.records.readFloatLE(this.skip(4)).toFixed(4));
  text = (): string => {
    const size = this.int() * 2;
    const start = this.skip(size);
    return this.records.toString('utf16le', start, start + size);
  };
  list = <T>(read: () => T): T[] => Array.from({ length: this.int() }, read);

  skip(size: number): number {
    this.position += size;
    return this.position - size;
  }

  /** The number of an object, which `read` reads unless it was written before. */
  object(read: (id: number) => void): number {
    const marker = this.short();
    if (marker === KNOWN_OBJECT) return this.short();
    if (marker !== NEW_OBJECT) throw new Error(`No object at ${this.position}`);
    this.skip(4);
    const id = this.short();
    read(id);
    return id;
  }

  finish(): void {
    if (this.position !== this.records.length) throw new Error('The table goes on');
  }
}

/** A piece of a costume: its kind, its archive, and its palettes. */
type TPiece = { type: number; file: string; palettes: string[] };
export type TItem = {
  id: number;
  name: string;
  type: number;
  /** 1 when it is sold for gold, 2 for cash, 3 for jewelry, 4 for costumes. */
  grade: number;
  /** What its abilities are drawn from. */
  abilities: TAbilityRange[][];
  /** 0 for everyone, 1 for men and 2 for women. */
  sex: number;
  /** The end of the archive's name. */
  file: string;
  /** What the original says of it. */
  about: string;
  dyes: number[];
  pieces: TPiece[];
};

const skipTree = (reader: RecordReader): void => {
  reader.text();
  reader.text();
  reader.list(() => [reader.text(), reader.text()]);
  reader.list(() => {
    skipTree(reader);
  });
};

export const readItems = (file: Buffer): TItem[] => {
  const reader = new RecordReader(readDataTable(file));
  const { records } = reader;
  // The classes of items differ only in what comes last.
  const isOver = () =>
    reader.position === records.length ||
    (records.readUInt16LE(reader.position + 4) === NEW_OBJECT &&
      records.readUInt32LE(reader.position + 12) === records.readUInt32LE(reader.position));

  const groups = new Map<number, TAbilityRange[]>();
  const items = reader.list(() => {
    const item: TItem = {
      id: reader.int(),
      name: '',
      type: 0,
      grade: 0,
      abilities: [],
      sex: 0,
      file: '',
      about: '',
      dyes: [],
      pieces: [],
    };
    reader.object(() => {
      reader.skip(4);
      item.name = reader.text();
      item.grade = reader.byte();
      item.type = reader.short();
      reader.skip(11);
      item.sex = reader.byte();
      item.file = reader.text();
      item.about = reader.text().trim();
      reader.skip(8);
      reader.text();
      item.abilities = reader.list(() => {
        const id = reader.object((group) => {
          const read = () => ({ type: reader.byte(), from: reader.float(), to: reader.float() });
          groups.set(group, reader.list(read));
        });
        return groups.get(id) ?? [];
      });
      if (reader.byte() && reader.short() === NEW_TREE) {
        reader.skip(2);
        skipTree(reader);
      } else if (records.readUInt8(reader.position - 1) !== 0) reader.skip(2);
      if (isOver()) return;
      reader.skip(1);
      item.dyes = [reader.short(), reader.short(), reader.short()];
      if (isOver()) return;
      reader.list(() =>
        reader.object(() => {
          item.pieces.push({
            type: reader.byte(),
            file: reader.text(),
            palettes: [reader.text(), reader.text(), reader.text()].filter(Boolean),
          });
        }),
      );
    });
    return item;
  });
  reader.finish();
  return items;
};

/** What the abilities are called, by number, with where their value goes: from `data08.0m`. */
export const readAbilityTexts = (file: Buffer): Record<string, string> => {
  const reader = new RecordReader(readDataTable(file));
  const texts = reader.list(() => {
    // Its key, and what kind of object it is.
    reader.skip(9);
    const text = [String(reader.byte()), reader.text()] as const;
    reader.skip(9);
    return text;
  });
  return Object.fromEntries(texts);
};

/** The dyes, each with the name of its palette. */
export const readDyes = (file: Buffer): TDye[] => {
  const reader = new RecordReader(readDataTable(file));
  const dyes = reader.list(() => {
    const id = reader.short();
    // Its place among those of its kind.
    reader.skip(2);
    const isSkin = reader.byte() === 1;
    const name = reader.text().replaceAll(/\s+/g, ' ').trim();
    const palette = reader.text();
    const tab = reader.byte();
    const isPremium = reader.byte() === 1;
    return { id, name, tab, palette, ...(isSkin && { isSkin }), ...(isPremium && { isPremium }) };
  });
  reader.finish();
  return dyes;
};

/** What the shop says of something it has, for whichever time or number. */
type TStock = { level: number; about: string; badge?: 'new' | 'hot' };
/** `days` is 0 for something that never wears out. */
export type TOffer = TStock & {
  /** 0 for a bingo card, which is `cardId`. */
  itemId: number;
  cardId: number;
  days: number;
  count: number;
  /** How many Bordeaux rubies come with it. */
  rubies: number;
  isGold: boolean;
  price: number;
};

const BADGES = [undefined, 'new', 'hot'] as const;

export const readShop = (file: Buffer): TOffer[] => {
  const reader = new RecordReader(readDataTable(file));
  const stocks = new Map<number, TStock>();
  const offers: { stock: number; offer: Omit<TOffer, keyof TStock> }[] = [];
  const readStock = (id: number): void => {
    reader.skip(6);
    reader.text();
    reader.text();
    const about = reader.text();
    const level = reader.short();
    const badge = BADGES[reader.byte()];
    stocks.set(id, { level, about, ...(badge && { badge }) });
    reader.list(() => reader.object(readOffer));
  };
  const readOffer = (): void => {
    reader.skip(4);
    const stock = reader.object(readStock);
    const itemId = reader.int();
    const count = reader.short();
    const days = reader.short();
    // Which item comes with it: only ever the ruby.
    reader.skip(4);
    const rubies = reader.int();
    const cardId = reader.int();
    reader.skip(4);
    const isGold = reader.byte() === 0;
    const price = reader.int();
    reader.skip(1);
    reader.text();
    reader.skip(1);
    offers.push({ stock, offer: { itemId, cardId, days, count, rubies, isGold, price } });
  };
  for (const read of [readStock, readOffer]) {
    reader.list(() => {
      reader.skip(4);
      reader.object(read);
    });
  }
  reader.finish();
  return offers.map(({ stock, offer }) => ({
    level: 1,
    about: '',
    ...stocks.get(stock),
    ...offer,
  }));
};

const CELLS = ['gem', 'free', 'ring'] as const;
/** The only kind of reward there is: an item. */
const ITEM_REWARD = 1;

/** The bingo cards, from `data09.0m`, without what only the shop knows of them. */
export const readBingoCards = (
  file: Buffer,
): (Omit<TBingoCard, keyof TGoods | 'about'> & Pick<TGoods, 'id' | 'name'> & { art: string })[] => {
  const reader = new RecordReader(readDataTable(file));
  const readNew = <T>(read: () => T): T => {
    let made: T | undefined;
    reader.object(() => {
      made = read();
    });
    if (made === undefined) throw new Error('Nothing on a bingo card is written twice');
    return made;
  };
  const cards = reader.list(() => {
    reader.skip(4);
    return readNew(() => {
      const [id, name] = [reader.int(), reader.text().trim()];
      reader.skip(1);
      const [size, lines, art] = [reader.byte(), reader.byte(), reader.text()];
      const sex = reader.byte() as TBingoCard['sex'];
      // The same as the cells.
      reader.list(() =>
        readNew(() => {
          reader.skip(10);
          return reader.text();
        }),
      );
      const cells = reader
        .list(() =>
          readNew(() => {
            const [position, kind] = [reader.byte(), CELLS[reader.byte()]];
            reader.skip(4);
            const [itemId, needed] = [reader.int(), reader.byte()];
            if (!kind || needed > 1) throw new Error(`Card ${id} has a cell of another kind`);
            return { position, cell: { kind, itemId } };
          }),
        )
        .sort((a, b) => a.position - b.position)
        .map(({ cell }) => cell);
      const rewards = reader.list(() =>
        readNew(() => {
          if (reader.byte() !== ITEM_REWARD) throw new Error(`Card ${id} gives something else`);
          const [itemId, weight, count] = [reader.int(), reader.int(), reader.int()];
          reader.skip(18);
          return { itemId, weight, count };
        }),
      );
      return { id, name, size, lines, art, sex, cells, rewards };
    });
  });
  reader.finish();
  return cards;
};
