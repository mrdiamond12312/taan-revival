import {
  JEWELRY,
  PART,
  type TBingoCatalog,
  type TEquipment,
  type TGoods,
  type TOutfit,
} from '@taan/game';

import { type TButtonArt } from '@/constants/ui-art';
import { describeAbility } from '@/helpers/describe-ability';
import { t } from '@/helpers/translate';
import { getBingoPictureUrl, getOutfitTextureUrl } from '@/services/art/api-services';
import type { TPurchase } from '@/services/wardrobe/services';

/** Anything the shop has. The kinds have numbers of their own, so `key` tells them apart. */
export type TOffer = TGoods & {
  key: string;
  kind: TPurchase['kind'];
  /** One of `PART` or `JEWELRY`, or 0 for what bingo takes. */
  type: number;
  sex: TOutfit['sex'];
  picture: string;
  details: string[];
};
const BINGO_TYPE = 0;

type TSubTab = { art: TButtonArt; label: string; types: readonly number[] };
export type TShopTab = {
  art: TButtonArt;
  title: string;
  label: string;
  /** Without them it shows only what is new or sought after, of any type. */
  subTabs: readonly TSubTab[];
};
const all = (...types: number[]): TSubTab[] => [{ art: 'shop-all', label: t('All'), types }];

/**
 * The original's. Left out is what nothing here sells or uses: rings, which only bingo gives, and
 * the cards for another name or for soul points.
 */
export const TABS: readonly [TShopTab, ...TShopTab[]] = [
  { art: 'shop-hot', title: 'hot', label: t('Hot'), subTabs: all() },
  {
    art: 'shop-beauty',
    title: 'beauty',
    label: t('Beauty'),
    subTabs: all(PART.head, PART.eye, PART.mouth),
  },
  { art: 'shop-hair', title: 'hair', label: t('Hair'), subTabs: all(PART.hair) },
  {
    art: 'shop-fashion',
    title: 'fashion',
    label: t('Fashion'),
    subTabs: all(PART.clothes, PART.costume),
  },
  {
    art: 'shop-accessory',
    title: 'accessory',
    label: t('Accessories'),
    subTabs: [
      { art: 'shop-hat', label: t('Hats'), types: [PART.hat] },
      { art: 'shop-ear', label: t('Earrings'), types: [PART.ear] },
      { art: 'shop-glasses', label: t('Glasses'), types: [PART.glasses] },
      { art: 'shop-other', label: t('Other'), types: [PART.face, PART.back] },
    ],
  },
  {
    art: 'shop-game',
    title: 'game',
    label: t('Game'),
    subTabs: [
      { art: 'shop-bingo', label: t('Bingo'), types: [BINGO_TYPE] },
      { art: 'shop-bracelet', label: t('Bracelets'), types: [JEWELRY.bracelet] },
      { art: 'shop-necklace', label: t('Necklaces'), types: [JEWELRY.necklace] },
    ],
  },
];

/** Everything for sale, what is new first. */
export const getOffers = (
  outfits: readonly TOutfit[],
  equipment?: TEquipment,
  bingo?: TBingoCatalog,
): TOffer[] => {
  const jewelry = equipment?.jewelry ?? [];
  const offers: TOffer[] = [
    ...outfits.map((item) => ({
      ...item,
      key: `outfit-${item.id}`,
      kind: 'outfit' as const,
      picture: getOutfitTextureUrl(String(item.id), 'stock'),
      details: [],
    })),
    ...jewelry.map(({ abilities, ...item }) => ({
      ...item,
      key: `jewelry-${item.id}`,
      kind: 'jewelry' as const,
      sex: 0 as const,
      picture: getOutfitTextureUrl(String(item.id), 'stock'),
      details: abilities.flat().map((ability) => describeAbility(equipment?.texts, ability)),
    })),
    ...(bingo?.cards ?? []).map(({ id, name, level, price, isSilver, badge, sex, about }) => ({
      id,
      name,
      level,
      price,
      ...(isSilver && { isSilver }),
      ...(badge && { badge }),
      key: `card-${id}`,
      kind: 'card' as const,
      type: BINGO_TYPE,
      sex,
      picture: getBingoPictureUrl(`card-${id}-icon`),
      details: [about],
    })),
    ...(bingo?.gems ?? []).map((gem) => ({
      ...gem,
      key: `gem-${gem.id}`,
      kind: 'gem' as const,
      type: BINGO_TYPE,
      sex: 0 as const,
      picture: getBingoPictureUrl(`gem-${gem.id}-stock`),
      details: [t('Goes into bingo cards')],
    })),
  ];
  return offers
    .filter(({ price }) => price !== undefined)
    .sort((a, b) => Number(b.badge === 'new') - Number(a.badge === 'new'));
};
