import {
  getItem,
  HOMING_RANGE,
  NUKED_SPECIAL_DAMAGE,
  NUKES,
  planShot,
  SPECIAL_ITEM,
  STATUS_NUMBERS,
  type TCharacter,
  type TLaunch,
  type TStatus,
  WEAPONS,
} from '@taan/game';

import { t } from '@/helpers/translate';

export type TEffect = TStatus | 'rage';

const sumDamage = (volley: readonly TLaunch[]): number =>
  Math.round(volley.reduce((sum, { damage }) => sum + damage, 0));

type TSize = { radiusX: number; radiusY: number };
/** In percent of the area. */
const getGrowth = (from: TSize, to: TSize): number =>
  Math.round(((to.radiusX * to.radiusY) / (from.radiusX * from.radiusY) - 1) * 100);

/** What an item does to the shot of its user, in numbers, and what the whole shot then does. */
export const describeItem = (itemId: string, shooter: TCharacter): string[] => {
  const weapon = WEAPONS.find(({ id }) => id === shooter.weaponId);
  if (!weapon) return [];
  const isSpecial = shooter.usedItems.includes(SPECIAL_ITEM);
  const isNuked = shooter.usedItems.some((id) => getItem(id)?.isNuke);
  const item = getItem(itemId);
  const lines: string[] = [];

  if (itemId === SPECIAL_ITEM) {
    lines.push(t('Damage {damage}', { damage: sumDamage(weapon.specialVolley) }));
  }
  if (item?.isPower) {
    const [from, to] = isNuked
      ? [NUKES.nuclear.volley, NUKES['nuclear-power'].volley]
      : [weapon.volley, weapon.powerVolley];
    lines.push(
      isSpecial
        ? t('Does nothing for a special shot')
        : weapon.isDigger && !isNuked
          ? t('Hole +{percent}%', {
              percent: getGrowth(weapon.crater, weapon.powerCrater),
            })
          : t('Damage {from} → {to}', { from: sumDamage(from), to: sumDamage(to) }),
    );
  }
  if (item?.isNuke) {
    lines.push(
      isSpecial
        ? t('Damage +{percent}%', { percent: Math.round((NUKED_SPECIAL_DAMAGE - 1) * 100) })
        : t('Damage {damage}', { damage: sumDamage(NUKES.nuclear.volley) }),
    );
  }
  if (item?.volleys) lines.push(t('Volleys x{count}', { count: item.volleys }));
  if (item?.extraVolleys) lines.push(t('+{count} volleys', { count: item.extraVolleys }));
  if (item?.fan) lines.push(t('Missiles x{count}', { count: item.fan }));
  if (item?.damage) {
    const percent = Math.round((item.damage - 1) * 100);
    const isForHole = weapon.isDigger && (isSpecial || !isNuked);
    lines.push(
      isForHole ? t('Hole +{percent}%', { percent }) : t('Damage +{percent}%', { percent }),
    );
  }
  if (item?.isHoming) {
    lines.push(t('Turns to an enemy within {range} px', { range: HOMING_RANGE }));
  }

  const { missiles, damageShare } = planShot(shooter, weapon);
  lines.push(
    t('Whole shot: {count} missiles, up to {damage} damage', {
      count: missiles.length,
      damage: Math.round(sumDamage(missiles) * damageShare),
    }),
  );
  return lines;
};

const { poisonDamage, poisonMinHealth, stunWeakness, freezeWalk, stolen, bonus } = STATUS_NUMBERS;

/** What a status does to whoever has it, in numbers. */
export const describeStatus = (effect: TEffect, turns?: number, stacks = 1): string[] => {
  const weaker = [
    t('Damage -{percent}%', { percent: stolen }),
    t('Takes +{percent}% damage', { percent: stolen }),
  ];
  const lines: Record<TEffect, string[]> = {
    poison: [
      t('-{damage} HP at each own turn, down to {least} HP', {
        damage: poisonDamage * stacks,
        least: poisonMinHealth,
      }),
    ],
    stun: [
      t('Damage -{percent}%', { percent: stunWeakness }),
      t('Takes +{percent}% damage from hammers', { percent: bonus }),
    ],
    freeze: [t('Walks {percent}% less far', { percent: freezeWalk }), ...weaker],
    root: [t('Cannot walk'), ...weaker],
    boost: [
      t('Damage +{percent}%', { percent: stolen }),
      t('Takes -{percent}% damage', { percent: stolen }),
    ],
    rage: [t('Damage +{percent}%', { percent: bonus })],
  };
  if (stacks > 1) lines.poison.push(t('Poisoned by {count} shots', { count: stacks }));
  if (!turns) return lines[effect];
  const left = effect === 'poison' ? 'Turns left, of all players: {turns}' : 'Turns left: {turns}';
  return [...lines[effect], t(left, { turns })];
};
