import type { TOutfit } from './characters';
import { createMasterRing, getSetAbilities, type TAbility } from './equipment';
import {
  getItemStrength,
  getVolleyCount,
  hasNuke,
  hasSpecial,
  ITEM_SLOTS,
  SPECIAL_ITEM,
} from './items';
import type { TCharacter, TMatchState } from './match';
import { DIFFICULTIES } from './missions';
import { pickOutfit } from './outfits';
import { getPoisonStacks, isEnraged, MAX_POISON_STACKS } from './statuses';
import { MAX_WIND } from './weapons';

/** How good a bot is. The original has no bots; the last one is the user's idea: it never misses. */
export const BOT_LEVELS = [...DIFFICULTIES, 'nightmare'] as const;
export type TBotLevel = (typeof BOT_LEVELS)[number];

/** What a bot is like, whatever it holds. */
export const BOT_TRAITS = [
  'brute',
  'hunter',
  'avenger',
  'collector',
  'careful',
  'joker',
  'pissed',
  'direct',
  'cocky',
] as const;
export type TBotTrait = (typeof BOT_TRAITS)[number];

/**
 * The damage that the ring of a bot adds. The original's diamond ring gives 3 to 12; which bot gets
 * how much is an estimate.
 */
const RINGS: Record<TBotLevel, number> = { easy: 3, normal: 3, hard: 8, nightmare: 12 };

export type TBotGear = { id: string; level: TBotLevel; hasSet: boolean; hasRing: boolean };

/** What a bot gets from the clothes everyone sees on it, by their `grades`, and from its ring. */
export const getBotAbilities = (
  { id: botId, level, hasSet, hasRing }: TBotGear,
  outfits: readonly TOutfit[],
  grades: Readonly<Record<string, number>>,
): TAbility[] => [
  ...(hasSet ? getSetAbilities(pickOutfit(botId, outfits).map((id) => grades[id] ?? 0)) : []),
  ...(hasRing ? createMasterRing(RINGS[level]) : []),
];

/** How near two enemies are when one blast reaches both. */
const CROWD_RANGE = 150;
const NEAR = 800;
/** Too weak for poison, which stops at 200. */
const POISON_PROOF = 220;
const DYING = 250;
/** How much stronger an item must be to be always used first. */
const WHIM = 0.5;

/**
 * From 0 to 1, always the same for this bot in this turn, so that it keeps to its mind between
 * two actions, and has another one in the next turn.
 */
export const getMood = ({ turn }: TMatchState, { id }: TCharacter, about: string): number => {
  let hash = 2166136261;
  for (const letter of `${turn}/${id}/${about}`) {
    hash = Math.imul(hash ^ letter.charCodeAt(0), 16777619);
  }
  return ((hash ^ (hash >>> 15)) >>> 0) / 2 ** 32;
};

const isAlive = ({ health }: TCharacter): boolean => health > 0;
const getWeakness = ({ health, maxHealth }: TCharacter): number => 1 - health / maxHealth;
const getNearness = (bot: TCharacter, enemy: TCharacter): number =>
  Math.max(0, 1 - Math.abs(enemy.x - bot.x) / NEAR);

/** What this weapon makes of an enemy, as a share of a plain hit. */
export const getWeaponTaste = (
  { characters, craters, wind }: TMatchState,
  bot: TCharacter,
  enemy: TCharacter,
): number => {
  const others = characters.filter((c) => isAlive(c) && c.team === enemy.team && c.id !== enemy.id);
  const crowd = others.filter(({ x }) => Math.abs(x - enemy.x) < CROWD_RANGE);
  switch (bot.weaponId) {
    case 'cannon':
    case 'dynamite':
    case 'dragon':
      return 1 + crowd.length * 0.25;
    case 'gun':
      return enemy.health <= DYING ? 1.4 : 1;
    case 'crossbow':
      return 1 + getWeakness(enemy) * 0.5;
    case 'paper':
      return (enemy.x - bot.x) * wind > 0 ? 1 + (Math.abs(wind) / MAX_WIND) * 0.4 : 1;
    case 'fan':
      // It goes on digging where the ground is thin already.
      return 1 + Math.min(3, craters.filter(({ x }) => Math.abs(x - enemy.x) < 60).length) * 0.15;
    case 'fish':
      return 1.3 - getWeakness(enemy) * 0.3;
    case 'thunder':
      return 1 + getNearness(bot, enemy) * 0.5;
    case 'budu':
      if (getPoisonStacks(enemy) === MAX_POISON_STACKS) return 0.6;
      if (enemy.health <= POISON_PROOF) return 0.8;
      // One more on the same is good, but one more victim is better.
      if (enemy.statuses.poison) return 1;
      return 1.2 + crowd.filter(({ statuses }) => !statuses.poison).length * 0.25;
    // The hammer's taste for the dizzy is in how much more they suffer from it.
    default:
      return 1;
  }
};

/** Whom this one would rather hit, as a share of a plain hit. */
export const getTraitTaste = (
  state: TMatchState,
  bot: TCharacter,
  enemy: TCharacter,
  trait: TBotTrait | undefined,
): number => {
  switch (trait) {
    case 'brute':
      return 1 + getNearness(bot, enemy) * 0.6;
    case 'hunter':
      return 1 + getWeakness(enemy) * 0.8;
    case 'avenger':
      return bot.hurtBy.includes(enemy.id) ? 1.6 : 1;
    case 'joker':
      return 0.7 + getMood(state, bot, enemy.id) * 0.8;
    case 'pissed':
      // Against the wind a shot comes down steeply, and digs where they stand.
      return (enemy.x - bot.x) * state.wind < 0 ? 1 + (Math.abs(state.wind) / MAX_WIND) * 0.4 : 1;
    case 'cocky':
      return 1 + (1 - getWeakness(enemy)) * 0.8;
    case 'direct':
    case 'collector':
    case 'careful':
    case undefined:
      return 1;
  }
};

type TItemHabit = { chance: number; count: number };

/** The slot of what to use before a shot that will `isSure`ly hit or not, if anything. */
export const chooseItemSlot = (
  state: TMatchState,
  bot: TCharacter,
  level: TBotLevel,
  trait: TBotTrait | undefined,
  { chance, count }: TItemHabit,
  isSure: boolean,
  random: () => number,
): number | undefined => {
  // It comes last: what goes with it was chosen before.
  if (bot.usedItems.includes(SPECIAL_ITEM)) return undefined;
  const isSpecial = hasSpecial(bot);
  const held = bot.items.flatMap((item, slot) => (item ? [{ item, slot }] : []));
  const isPerfect = level === 'nightmare';
  if (level === 'easy' || (trait === 'joker' && !isPerfect)) {
    if (bot.usedItems.length >= count || random() >= chance) return undefined;
    return held[Math.floor(random() * held.length)]?.slot;
  }
  // These throw in all they have.
  const isAllIn = !isPerfect && (trait === 'brute' || isEnraged(bot));
  if (bot.usedItems.length >= (isAllIn ? ITEM_SLOTS : count)) return undefined;
  if (!isAllIn && !isSure && (isPerfect || level === 'hard' || trait === 'careful'))
    return undefined;
  if (!isAllIn && random() >= chance) return undefined;

  const healthy = state.characters.filter(
    (c) => isAlive(c) && c.team !== bot.team && !c.statuses.poison && c.health > POISON_PROOF,
  );
  const isSpreading = bot.weaponId === 'budu' && healthy.length > 1;
  const wanted = held.filter(
    ({ item }) =>
      getItemStrength(item, isSpecial) > 1 &&
      (bot.weaponId !== 'budu' ||
        isSpreading ||
        isAllIn ||
        held.length === ITEM_SLOTS ||
        getVolleyCount(item) === 1),
  );
  // The strongest first. A doll with someone to poison needs many shots, and no nuke, which
  // poisons nobody.
  const getWorth = (item: string) =>
    (isSpreading
      ? getVolleyCount(item) - Number(hasNuke([item]))
      : getItemStrength(item, isSpecial)) +
    random() * WHIM;
  return wanted
    .map(({ item, slot }) => ({ slot, worth: getWorth(item) }))
    .sort((a, b) => b.worth - a.worth)[0]?.slot;
};
