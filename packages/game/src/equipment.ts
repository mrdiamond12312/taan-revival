import type { TGoods } from './characters';

/*
 * What clothes and jewelry add to a character. The numbers are the original's, from `data00.0m`
 * and `data08.0m`; `refs/handover/notes/equipment.md` has all of them.
 */

/** The kinds of jewelry, by the original's numbers, as in `PART`. */
export const JEWELRY = { necklace: 23, bracelet: 24, ring: 25 } as const;

/** Something a worn item changes, by the original's number of the ability. */
export type TAbility = { type: number; value: number };
/** The value is drawn when someone gets the item. For what takes something away, both are negative. */
export type TAbilityRange = { type: number; from: number; to: number };
/** A piece gets one ability of each group, and for an empty group one more of any other. */
export type TJewelry = TGoods & {
  /** One of `JEWELRY`. */
  type: number;
  abilities: TAbilityRange[][];
};
export type TEquipment = {
  /** What each ability is called, by its number, in the original's words. `%s` or the like is its value. */
  texts: Record<string, string>;
  /** Of clothes by id: 1 for the plain ones, mostly sold for gold, 2 for those sold for cash. Others count for no set. */
  grades: Record<string, number>;
  jewelry: TJewelry[];
};

/** The original's numbers. For what takes something away, the value is negative. */
export const ABILITY = {
  /** Added to how far a ghost flies, and to the milliseconds a character can walk. */
  ghostMove: 1,
  walkTime: 2,
  /** Per cent of the damage to teammates; negative. */
  friendlyFire: 3,
  health: 4,
  charge: 5,
  /** Damage, not per cent. */
  attack: 6,
  /** Per cent. */
  catchRadius: 7,
  ghostCatchRadius: 8,
  /** Degrees that the weapon can aim higher, a guess, and lower. */
  highestAngle: 11,
  lowestAngle: 12,
  /** A share of 1, like every other defense. */
  defense: 13,
  /** Damage, for a hit that does little or much. */
  weakHit: 14,
  strongHit: 15,
  /** Per cent, with an item for more damage. */
  boostedAttack: 16,
  boostPerKill: 17,
  attackPerLostMate: 18,
  attackOnSeveral: 19,
  attackOnCaptain: 20,
  /** Damage, with the POWER item. */
  powerAttack: 21,
  boostWhenWeak: 22,
  /** Per cent of what one suffers. */
  hurtHeavily: 23,
  hurtAgain: 25,
  hurt: 26,
  /** Per cent of what hits leave behind that does not stay. */
  resistance: 27,
  defenseWhenLast: 28,
  hurtBySpecial: 29,
  defenseAtFirst: 30,
  defenseAtLast: 31,
  /** One more item slot, and twice the gold of a card. */
  necklace: 200,
  /** Rooms of this host pay a tenth more. */
  superRoom: 201,
} as const;

/**
 * They do nothing here, so nobody draws them: the turns do not wait longer for whoever took their
 * time (9 and 10), and holes are as large for everyone (24).
 */
const UNUSED = [9, 10, 24];

/** The abilities from 32 on: each turns this weapon into its better form, which also hurts more. */
export const UPGRADES = [
  'cannon',
  'dynamite',
  'gun',
  'crossbow',
  'paper',
  'hammer',
  'fan',
  'flyingdagger',
  'bee',
  'fish',
  'thunder',
  'budu',
  // Not the original's: its numbers end before these.
  'boomerang',
  'marbles',
  'gravitydagger',
];
const FIRST_UPGRADE = 32;
/** The ability of a ring for this weapon. */
export const getUpgradeType = (weaponId: string): number =>
  FIRST_UPGRADE + UPGRADES.indexOf(weaponId);

/** What clothes of the same grade give together, from this many `pieces` on: any kinds will do. */
export type TSetAbility = TAbility & { pieces: number };
/** The number of pieces is from the original's card of a premium item. For plain ones it is a guess. */
export const SET_ABILITIES: Record<1 | 2, TSetAbility[]> = {
  1: [
    { pieces: 1, type: ABILITY.friendlyFire, value: -20 },
    { pieces: 2, type: ABILITY.walkTime, value: 200 },
    { pieces: 2, type: ABILITY.ghostMove, value: 50 },
    { pieces: 3, type: ABILITY.charge, value: 10 },
    { pieces: 4, type: ABILITY.health, value: 20 },
    { pieces: 4, type: ABILITY.attack, value: 5 },
  ],
  2: [
    { pieces: 1, type: ABILITY.friendlyFire, value: -40 },
    { pieces: 2, type: ABILITY.walkTime, value: 500 },
    { pieces: 2, type: ABILITY.ghostMove, value: 100 },
    { pieces: 3, type: ABILITY.charge, value: 20 },
    { pieces: 4, type: ABILITY.health, value: 50 },
    { pieces: 4, type: ABILITY.attack, value: 10 },
  ],
};

/** How many of these clothes count for a set. A guess: a premium piece counts for the plain one too. */
export const countSetPieces = (grades: readonly number[], grade: 1 | 2): number =>
  grades.filter((worn) => worn === 2 || worn === grade).length;

/** What clothes give together, by their grades: of each ability only the better one. */
export const getSetAbilities = (grades: readonly number[]): TSetAbility[] => {
  const [plain, premium] = ([1, 2] as const).map((grade) =>
    SET_ABILITIES[grade].filter(({ pieces }) => pieces <= countSetPieces(grades, grade)),
  );
  return [...new Map([...(plain ?? []), ...(premium ?? [])].map((o) => [o.type, o])).values()];
};

/** What a new piece of jewelry gets, for good. `random` gives 0 to 1, as `Math.random` does. */
export const drawAbilities = (
  groups: readonly TAbilityRange[][],
  random: () => number,
): TAbility[] => {
  const drawn: TAbility[] = [];
  const useful = groups.map((group) => group.filter(({ type }) => !UNUSED.includes(type)));
  const all = useful.flat();
  // Those for the empty groups come last, so that they do not take from the others.
  for (const group of [...useful].sort((a, b) => Number(b.length > 0) - Number(a.length > 0))) {
    const choices = (group.length > 0 ? group : all).filter(({ type }) =>
      drawn.every((ability) => ability.type !== type),
    );
    const chosen = choices[Math.floor(random() * choices.length)];
    if (!chosen) continue;
    // Not rounded, as its rating depends on what is behind the number shown.
    drawn.push({
      type: chosen.type,
      value: chosen.from + (chosen.to - chosen.from) * random(),
    });
  }
  return drawn;
};

const RATINGS = ['C-', 'C', 'C+', 'B-', 'B', 'B+', 'A-', 'A', 'A+', 'S'];

/**
 * How good a drawn value is; undefined for a fixed one. Ten equal steps are a guess that fits the
 * four ratings on the original's card of a ring (C-, C+, A- and S).
 */
export const getRating = (
  { type, value }: TAbility,
  groups: readonly TAbilityRange[][],
): string | undefined => {
  const range = groups.flat().find((o) => o.type === type);
  if (!range || range.from === range.to) return undefined;
  const share = (value - range.from) / (range.to - range.from);
  // The small number is for 0.3 that comes out as 0.2999.
  const step = Math.floor(share * RATINGS.length + 1e-6);
  return RATINGS[Math.max(0, Math.min(RATINGS.length - 1, step))];
};

/** How much everything worn changes something, in the unit of `ABILITY`. */
export const sumAbility = (abilities: readonly TAbility[], type: number): number =>
  abilities.reduce((sum, ability) => sum + (ability.type === type ? ability.value : 0), 0);

/** What the better form of a weapon adds to its damage; undefined without a ring for it. */
export const getUpgrade = (
  abilities: readonly TAbility[],
  weaponId: string,
): number | undefined => {
  return !UPGRADES.includes(weaponId)
    ? undefined
    : abilities.find(({ type }) => type === getUpgradeType(weaponId))?.value;
};

/** What the art of this weapon is called: the better form, with a ring for it, has its own. */
export const getForm = (abilities: readonly TAbility[] | undefined, weaponId: string): string =>
  getUpgrade(abilities ?? [], weaponId) === undefined ? weaponId : `${weaponId}2`;

/** A ring for the better form of every weapon. The original's are for one weapon each. */
export const createMasterRing = (value: number): TAbility[] =>
  UPGRADES.map((id) => ({ type: getUpgradeType(id), value }));

export type TDeeds = {
  isWon: boolean;
  isAlive: boolean;
  isWonAsCaptain: boolean;
  medals: number;
  /** Of players only: those of a mission count for nothing. */
  kills: number;
};
/** From each of these numbers on: more experience, then more gold. */
const PAY: [first: number, count: (deeds: TDeeds) => number][] = [
  [100, () => 1],
  [102, ({ isWon }) => Number(isWon)],
  [104, ({ isWon }) => Number(!isWon)],
  [106, ({ medals }) => medals],
  [110, ({ kills }) => kills],
  [112, ({ isWonAsCaptain }) => Number(isWonAsCaptain)],
  [114, ({ isAlive }) => Number(isAlive)],
];

/** What bracelets add to the pay of a match. */
export const getJewelryPay = (
  abilities: readonly TAbility[],
  pay: { exp: number; gold: number },
  deeds: TDeeds,
): { exp: number; gold: number } => {
  const getPercent = (offset: 0 | 1): number =>
    PAY.reduce(
      (sum, [first, count]) => sum + sumAbility(abilities, first + offset) * count(deeds),
      0,
    );
  return {
    exp: Math.floor((pay.exp * getPercent(0)) / 100),
    gold: Math.floor((pay.gold * getPercent(1)) / 100),
  };
};
