import { getLevelProgress } from '@taan/game';
import { useState } from 'react';

import type { TTipItem } from '@/components/ItemTip';
import { describeJewelry } from '@/helpers/describe-ability';
import { t, translateMessage } from '@/helpers/translate';
import { useGoods } from '@/hooks/useGoods';
import { useEquipment } from '@/services/art/services';
import { useProfile } from '@/services/auth/services';
import { useBingo } from '@/services/bingo/services';
import { useWardrobe, useWear, useWearJewelry } from '@/services/wardrobe/services';

/** As many as the original's picture has places. */
const PAGE_SIZE = 80;

export type TBagItem = {
  key: string;
  itemId: number;
  name: string;
  item: TTipItem | undefined;
  /** What it does. */
  lines: string[];
  label: string;
  expiresAt?: string | null | undefined;
  /** Of gems, which bingo takes and nobody wears. */
  count?: number;
  putOn?: () => void;
};

export const useBag = () => {
  const { data: profile } = useProfile();
  const { data: wardrobe, error } = useWardrobe();
  const { data: bingo } = useBingo();
  const equipment = useEquipment();
  const getGoods = useGoods();
  const wear = useWear();
  const wearJewelry = useWearJewelry();
  const [wantedPage, setPage] = useState(0);

  const isChanging = wear.isPending || wearJewelry.isPending;
  const changeClothes = (itemId: number, isWorn: boolean) => {
    if (!isChanging) wear.mutate({ itemId, isWorn });
  };
  const changeJewelry = (id: number, isWorn: boolean) => {
    if (!isChanging) wearJewelry.mutate({ id, isWorn });
  };

  const worn = wardrobe?.worn ?? [];
  const jewelry = wardrobe?.jewelry ?? [];
  // What is worn is only in its place on the character.
  const jewels: TBagItem[] = [
    ...jewelry
      .filter(({ isWorn }) => !isWorn)
      .map(({ id, itemId, abilities, expiresAt }) => {
        const { name, item } = getGoods(itemId);
        const action = t('Put on {name}', { name });
        const lines = describeJewelry(equipment, itemId, abilities);
        return {
          key: `jewelry-${id}`,
          itemId,
          name,
          item,
          lines,
          label: [action, ...lines].join('\n'),
          expiresAt,
          putOn: () => {
            changeJewelry(id, true);
          },
        };
      }),
    ...(bingo?.gems ?? []).map(({ itemId, count }) => {
      const { name, item, lines } = getGoods(itemId);
      return { key: `gem-${itemId}`, itemId, name, item, lines, label: name, count };
    }),
  ];
  const owned = wardrobe?.owned ?? [];
  const items = owned
    .filter((id) => !worn.includes(id))
    .map((id): TBagItem => {
      const { name, item, lines } = getGoods(id);
      return {
        key: `outfit-${id}`,
        itemId: id,
        name,
        item,
        lines,
        label: t('Put on {name}', { name }),
        expiresAt: wardrobe?.expires[id],
        putOn: () => {
          changeClothes(id, true);
        },
      };
    });
  const pageCount = Math.max(1, Math.ceil(items.length / PAGE_SIZE));
  const page = Math.min(wantedPage, pageCount - 1);
  const problem = wear.error ?? wearJewelry.error ?? error;

  return {
    profile,
    ...getLevelProgress(profile?.exp ?? 0),
    items: items.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE),
    jewels,
    isEmpty: wardrobe !== undefined && owned.length === 0,
    worn,
    dyes: wardrobe?.dyes ?? {},
    expires: wardrobe?.expires,
    jewelry,
    page,
    pageCount,
    setPage,
    problem: problem && translateMessage(problem.message),
    isChanging,
    takeOff: (itemId: number) => {
      changeClothes(itemId, false);
    },
    takeOffJewelry: (id: number) => {
      changeJewelry(id, false);
    },
  };
};
