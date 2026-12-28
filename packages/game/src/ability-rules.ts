import { ABILITY, getUpgrade, sumAbility } from './equipment';
import { getItem, type TShot } from './items';
import type { TCharacter, TMatchState } from './match';

/*
 * What the abilities of rings and clothes do to a hit. What each is about and its numbers are the
 * original's; the order they are applied in, and what its texts leave open, are guesses.
 */

export const getAbility = ({ abilities = [] }: TCharacter, type: number): number =>
  sumAbility(abilities, type);

const WEAK_HIT = 30;
const STRONG_HIT = 200;
const HEAVY_HIT = 350;
const LOW_HEALTH = 100;
/** A team of at least this many, of which one is left. */
const LAST_OF = 3;
const FIRST_HITS = 2;
const MANY_HITS = 6;

type THit = {
  state: TMatchState;
  shooter: TCharacter;
  target: TCharacter;
  shot: Pick<TShot, 'isNuke' | 'isSpecial'>;
  /** The missile's part of the damage of its volley, so that many small ones add no more than one. */
  share: number;
  /** From 0 to 1. */
  closeness: number;
  /** How many enemies the same explosion hurts. */
  struck: number;
  /** Not the first time in this turn. */
  isAgain: boolean;
};

/** In damage, and in percent. */
const getAttack = (whole: number, { state, shooter, target, shot, closeness, struck }: THit) => {
  const mine = (type: number) => getAbility(shooter, type);
  const items = shooter.usedItems.flatMap((id) => getItem(id) ?? []);
  const isBoosted = items.some(({ damage }) => damage);
  const upgrade = shot.isNuke ? 0 : (getUpgrade(shooter.abilities ?? [], shooter.weaponId) ?? 0);
  const power = items.some(({ isPower }) => isPower) ? mine(ABILITY.powerAttack) : 0;
  const lost = state.characters.filter((c) => c.team === shooter.team && c.health <= 0).length;
  return {
    added:
      (mine(ABILITY.attack) + upgrade + power) * closeness +
      (whole < WEAK_HIT ? mine(ABILITY.weakHit) : 0) +
      (whole > STRONG_HIT ? mine(ABILITY.strongHit) : 0),
    percent:
      (isBoosted ? mine(ABILITY.boostedAttack) : 0) +
      (isBoosted ? mine(ABILITY.boostPerKill) * shooter.score.kills : 0) +
      (isBoosted && shooter.health < LOW_HEALTH ? mine(ABILITY.boostWhenWeak) : 0) +
      mine(ABILITY.attackPerLostMate) * lost +
      (struck > 1 ? mine(ABILITY.attackOnSeveral) : 0) +
      (target.isCaptain ? mine(ABILITY.attackOnCaptain) : 0),
  };
};

/** What is left of the damage. */
const getDefense = (whole: number, { state, target, shot, isAgain }: THit): number => {
  const theirs = (type: number) => getAbility(target, type);
  const { timesHit = 0 } = target;
  const team = state.characters.filter((c) => c.team === target.team);
  const isLast = team.length >= LAST_OF && team.every((c) => c === target || c.health <= 0);
  const percent =
    theirs(ABILITY.hurt) +
    (whole > HEAVY_HIT ? theirs(ABILITY.hurtHeavily) : 0) +
    (isAgain ? theirs(ABILITY.hurtAgain) : 0) +
    (shot.isSpecial ? theirs(ABILITY.hurtBySpecial) : 0);
  const defense =
    theirs(ABILITY.defense) +
    (isLast ? theirs(ABILITY.defenseWhenLast) : 0) +
    (timesHit < FIRST_HITS ? theirs(ABILITY.defenseAtFirst) : 0) +
    (timesHit + 1 >= MANY_HITS ? theirs(ABILITY.defenseAtLast) : 0);
  return Math.max(0, 1 + percent / 100) * Math.max(0, 1 - defense);
};

/** `amount` is what the hit would do without any abilities. */
export const adjustDamage = (amount: number, hit: THit): number => {
  const { shooter, target, share } = hit;
  if (amount <= 0 || share <= 0 || shooter === target) return amount;
  // Also so that nothing is rounded differently without them.
  if (!shooter.abilities && !target.abilities) return amount;
  if (shooter.team === target.team) {
    return amount * Math.max(0, 1 + getAbility(shooter, ABILITY.friendlyFire) / 100);
  }
  const whole = amount / share;
  const { added, percent } = getAttack(whole, hit);
  const attacked = (whole + added) * (1 + percent / 100);
  return attacked * getDefense(attacked, hit) * share;
};

/** What a whole volley would do to someone, for bots to weigh: `amount` is without any abilities. */
export const estimateDamage = (
  amount: number,
  hit: Pick<THit, 'state' | 'shooter' | 'target' | 'shot'>,
  closeness = 1,
): number => adjustDamage(amount, { ...hit, share: 1, closeness, struck: 1, isAgain: false });
