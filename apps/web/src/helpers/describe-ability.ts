import { getRating, type TAbility, type TAbilityRange, type TEquipment } from '@taan/game';

/** `%+3.f` and the like in the original's texts, with how many decimals, and `%%` for `%`. */
const PLACEHOLDER = /%(?:%|\+3\.(\d?)f)/g;

const fill = (text: string, [from, to = from]: number[]): string =>
  text
    .replace(PLACEHOLDER, (placeholder, decimals?: string) => {
      if (placeholder === '%%' || from === undefined) return '%';
      const write = (value = 0) => `${value > 0 ? '+' : ''}${value.toFixed(Number(decimals ?? 0))}`;
      return from === to ? write(from) : `${write(from)} ~ ${write(to)}`;
    })
    .trim();

/** What a piece does, or may do: in the original's own words, by the number of the ability. */
export const describeAbility = (
  texts: Record<string, string> | undefined,
  ability: TAbility | TAbilityRange,
): string =>
  fill(
    texts?.[ability.type] ?? '',
    'value' in ability ? [ability.value] : [ability.from, ability.to],
  );

/** What a piece someone has does, with how good each of it is. */
export const describeJewelry = (
  equipment: TEquipment | undefined,
  itemId: number,
  abilities: readonly TAbility[],
): string[] => {
  const groups = equipment?.jewelry.find(({ id }) => id === itemId)?.abilities ?? [];
  return abilities.map((ability) => {
    const rating = getRating(ability, groups);
    return `${describeAbility(equipment?.texts, ability)}${rating ? ` ( ${rating} )` : ''}`;
  });
};
