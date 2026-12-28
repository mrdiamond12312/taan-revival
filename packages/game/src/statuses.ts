import { ABILITY, sumAbility } from './equipment';
import type { TCharacter, TMatchEvent, TMatchState, TStatus } from './match';
import { WALK_SPEED } from './movement';
import { getStamina, type TWeapon } from './weapons';

/*
 * What hits leave behind. The numbers are from the original's table of weapons, `data05.0m`, but
 * for what the fish moves to its owner: the original only tells that it does.
 */

/**
 * Poison counts everyone's turns, and one more here as the turn it comes in does not count. The
 * others count the ends of the turns of whoever has them. The table has a number for each kind.
 */
const TURNS: Record<TStatus, number> = { poison: 15 + 1, stun: 2, freeze: 2, root: 1, boost: 2 };
const POISON = { damage: 20, minHealth: 200 };
/** Every shot on someone poisoned adds the damage once more: the user's rule, up to a guess. */
export const MAX_POISON_STACKS = 5;
/** What a dizzy one still does of its damage. That it is about damage is a guess. */
const STUN_ATTACK = 0.9;
const FREEZE_STAMINA = 0.5;
const STOLEN_SHARE = 0.15;
/** Hammers hurt the dizzy more, and flying daggers everyone once their owner is this weak. */
const BONUS = { share: 1.4, health: 300 };

const isAlive = ({ health }: TCharacter): boolean => health > 0;

/** What each does, in percent but for the poison's health, for telling the player. */
export const STATUS_NUMBERS = {
  poisonDamage: POISON.damage,
  poisonMinHealth: POISON.minHealth,
  stunWeakness: Math.round((1 - STUN_ATTACK) * 100),
  freezeWalk: Math.round((1 - FREEZE_STAMINA) * 100),
  stolen: Math.round(STOLEN_SHARE * 100),
  bonus: Math.round((BONUS.share - 1) * 100),
} as const;

export const isEnraged = ({ weaponId, health }: TCharacter): boolean =>
  weaponId === 'flyingdagger' && health > 0 && health <= BONUS.health;

const getStolenShare = ({ statuses }: TCharacter): number =>
  (statuses.boost ? STOLEN_SHARE : 0) - (statuses.freeze || statuses.root ? STOLEN_SHARE : 0);
export const getAttackShare = (character: TCharacter): number =>
  (1 + getStolenShare(character)) *
  (character.statuses.stun ? STUN_ATTACK : 1) *
  (isEnraged(character) ? BONUS.share : 1);
export const getExposedShare = (character: TCharacter): number => 1 - getStolenShare(character);
export const getBonusShare = (shooter: TCharacter, target: TCharacter): number =>
  shooter.weaponId === 'hammer' && target.statuses.stun ? BONUS.share : 1;

/** Pixels a character can walk in its turn. */
export const getTurnStamina = ({ weaponId, statuses, abilities = [] }: TCharacter): number => {
  if (statuses.root) return 0;
  const extra = (sumAbility(abilities, ABILITY.walkTime) * WALK_SPEED) / 1000;
  return Math.round((getStamina(weaponId) + extra) * (statuses.freeze ? FREEZE_STAMINA : 1));
};

/** Hitting someone again only makes it last as long as the first time. */
export const inflict = (
  target: TCharacter,
  shooter: TCharacter,
  kind: NonNullable<TWeapon['inflicts']>,
  isSpecial: boolean,
): void => {
  const status = kind === 'freeze' && isSpecial ? 'root' : kind;
  target.statuses[status] = TURNS[status];
  if (kind === 'freeze') shooter.statuses.boost = TURNS.boost;
};

export const getPoisonStacks = ({ statuses, poisonStacks = 1 }: TCharacter): number =>
  statuses.poison ? poisonStacks : 0;
/** Once for a whole shot, however many of its missiles hit. `before` is from `getPoisonStacks`. */
export const stackPoison = (target: TCharacter, before: number): void => {
  target.poisonStacks = Math.min(MAX_POISON_STACKS, before + 1);
};

const sufferPoison = (character: TCharacter, at: number, events: TMatchEvent[]): void => {
  const amount = Math.min(
    POISON.damage * getPoisonStacks(character),
    character.health - POISON.minHealth,
  );
  if (amount <= 0) return;
  character.health -= amount;
  const { id, health } = character;
  events.push({ type: 'damage', at, id, amount, health });
};

/**
 * Between the turn of `played` and the one of `next`. Scarecrows have no turns of their own, so
 * each counts.
 */
export const passStatuses = (
  state: TMatchState,
  played: TCharacter[],
  next: TCharacter,
  at: number,
  events: TMatchEvent[],
): void => {
  for (const character of state.characters.filter(isAlive)) {
    const isMonster = character.monsterId !== undefined;
    const begins = character === next || isMonster;
    const ends = played.includes(character) || isMonster;
    if (begins) sufferPoison(character, at, events);
    character.statuses = Object.fromEntries(
      Object.entries(character.statuses).flatMap(([status, turns]) => {
        const left = status === 'poison' || ends ? turns - 1 : turns;
        return left > 0 ? [[status, left]] : [];
      }),
    );
  }
};
