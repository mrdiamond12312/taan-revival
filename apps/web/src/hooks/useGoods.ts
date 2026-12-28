import { JEWELRY } from '@taan/game';

import type { TTipItem } from '@/components/ItemTip';
import { describeAbility } from '@/helpers/describe-ability';
import { t } from '@/helpers/translate';
import { getBingoPictureUrl, getOutfitTextureUrl } from '@/services/art/api-services';
import { useBingoCatalog, useEquipment, useOutfits } from '@/services/art/services';

type TFound = {
  name: string;
  picture: string;
  isGem: boolean;
  item: TTipItem | undefined;
  /** What it does, or may do before someone has it. */
  lines: string[];
};

/** Finds a gem, a ring or something to wear, which share their numbers. */
export const useGoods = () => {
  const gems = useBingoCatalog()?.gems ?? [];
  const equipment = useEquipment();
  const outfits = useOutfits() ?? [];
  return (itemId: number): TFound => {
    const gem = gems.find(({ id }) => id === itemId);
    if (gem) {
      const picture = getBingoPictureUrl(`gem-${itemId}-stock`);
      const lines = [t('Goes into bingo cards')];
      return { name: gem.name, picture, isGem: true, item: gem, lines };
    }
    const piece = equipment?.jewelry.find(({ id }) => id === itemId);
    const item = piece ?? outfits.find(({ id }) => id === itemId);
    const abilities = piece?.abilities ?? [];
    return {
      name: item?.name ?? '',
      picture: getOutfitTextureUrl(String(itemId), 'icon'),
      isGem: false,
      item,
      // A ring gets one of dozens for each.
      lines:
        piece?.type === JEWELRY.ring
          ? [t('{count} random abilities', { count: abilities.length })]
          : abilities.flat().map((ability) => describeAbility(equipment?.texts, ability)),
    };
  };
};
