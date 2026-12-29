import { PART, type TOutfit, type TSex } from './characters';

/** How likely someone wears one, for what is not always worn. */
const CHANCES: [type: number, chance: number][] = [
  [PART.hat, 0.5],
  [PART.glasses, 0.2],
  [PART.ear, 0.2],
  [PART.face, 0.2],
];
const COSTUME_CHANCE = 0.15;
const ALWAYS = [PART.clothes, PART.hair, PART.eye, PART.mouth];

/** The same numbers for the same player (FNV-1a, then mulberry32). */
const createRandom = (text: string) => {
  let state = Array.from(text).reduce(
    (hash, letter) => Math.imul(hash ^ letter.charCodeAt(0), 0x01000193),
    0x811c9dc5,
  );
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), state | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 2 ** 32;
  };
};

/** For bots, and what is suggested to a new player: worked out from the id. */
export const getSex = (playerId: string): TSex => (createRandom(playerId)() < 0.5 ? 1 : 2);

/** Whether someone may wear it. Nothing for one sex only fits before a player has chosen theirs. */
export const isFitting = (item: Pick<TOutfit, 'sex'>, sex: TSex | null): boolean =>
  item.sex === 0 || item.sex === sex;

/** One of a type from the shop, or none when nothing fits. */
const pickOne = (
  outfits: readonly TOutfit[],
  type: number,
  sex: TSex,
  random: () => number,
): number[] => {
  const choices = outfits.filter(
    (o) => o.price !== undefined && o.type === type && isFitting(o, sex),
  );
  const chosen = choices[Math.floor(random() * choices.length)];
  return chosen ? [chosen.id] : [];
};

/**
 * What a new player starts with, by id: one of every kind, as each counts for the abilities of a
 * set. No costume: it counts for none, and hides the others.
 */
export const suggestOutfit = (
  playerId: string,
  outfits: readonly TOutfit[],
  sex: TSex,
): number[] => {
  const random = createRandom(playerId);
  const types = [...ALWAYS, PART.head, ...CHANCES.map(([type]) => type)];
  return types.flatMap((type) => pickOne(outfits, type, sex, random));
};

/**
 * What a player looks like, from the skin outwards: names of folders with outfits. Whoever wears
 * nothing of their own (`worn`, by id) has a look that is always the same, so nobody is naked;
 * of it, only clothes, hair and face stay below what they do wear.
 */
export const pickOutfit = (
  playerId: string,
  outfits: readonly TOutfit[],
  worn: readonly number[] = [],
  chosenSex?: TSex | null,
): string[] => {
  const random = createRandom(playerId);
  const drawnSex = random() < 0.5 ? 1 : 2;
  const sex = chosenSex ?? drawnSex;
  const pick = (type: number): string[] => pickOne(outfits, type, sex, random).map(String);
  const extras = CHANCES.flatMap(([type, chance]) => (random() < chance ? pick(type) : []));
  const costume = random() < COSTUME_CHANCE ? pick(PART.costume) : [];
  const basics = [sex === 1 ? 'male' : 'female', ...ALWAYS.flatMap(pick)];
  if (worn.length === 0) return [...basics, ...extras, ...costume];
  // A costume covers the clothes worn with it.
  const costumes = new Set(outfits.filter(({ type }) => type === PART.costume).map(({ id }) => id));
  const outermost = [...worn].sort((a, b) => Number(costumes.has(a)) - Number(costumes.has(b)));
  return [...basics, ...outermost.map(String)];
};

/** What someone wears after putting something on: only one of each type. */
export const putOn = (
  worn: readonly number[],
  item: TOutfit,
  outfits: readonly TOutfit[],
): number[] => {
  const sameType = new Set(outfits.filter(({ type }) => type === item.type).map(({ id }) => id));
  return [...worn.filter((id) => !sameType.has(id)), item.id];
};

/** What someone would wear with all of these on, too. Each comes over a costume that hid it. */
export const tryOn = (
  worn: readonly number[],
  items: readonly TOutfit[],
  outfits: readonly TOutfit[],
): number[] =>
  items.reduce<number[]>(
    (ids, item) => {
      const next = putOn(ids, item, outfits);
      if (item.type === PART.costume) return next;
      const hiding = outfits.filter((o) => o.type === PART.costume && o.types.includes(item.type));
      return next.filter((id) => !hiding.some((costume) => costume.id === id));
    },
    [...worn],
  );
