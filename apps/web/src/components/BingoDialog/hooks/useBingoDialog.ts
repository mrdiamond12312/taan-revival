import { isCardComplete } from '@taan/game';
import { useState } from 'react';

import { pickCell } from '@/components/BingoDialog/helpers/pick-cell';
import { t, translateMessage } from '@/helpers/translate';
import { useGoods } from '@/hooks/useGoods';
import { useBingoCatalog } from '@/services/art/services';
import { useBingo, useClaimReward, useDeleteCard, useFillCell } from '@/services/bingo/services';
import { useWardrobe } from '@/services/wardrobe/services';

export const useBingoDialog = () => {
  const catalog = useBingoCatalog();
  const { data: bingo, error } = useBingo();
  const { data: wardrobe } = useWardrobe();
  const fill = useFillCell();
  const remove = useDeleteCard();
  const claim = useClaimReward();
  const getGoods = useGoods();
  const [selectedId, setSelectedId] = useState<number>();
  /** The cell that a ring is being chosen for. */
  const [ringCell, setRingCell] = useState<number>();
  const [isDeleting, setIsDeleting] = useState(false);
  const [prize, setPrize] = useState('');

  const cards = (bingo?.cards ?? []).flatMap((owned) => {
    const card = catalog?.cards.find(({ id }) => id === owned.cardId);
    return card ? [{ ...owned, card }] : [];
  });
  const selected = cards.find(({ id }) => id === selectedId) ?? cards[0];
  // A worn ring has to be taken off first.
  const rings = (wardrobe?.jewelry ?? []).filter(({ isWorn }) => !isWorn);
  const countOwned = (itemId: number) =>
    bingo?.gems.find((gem) => gem.itemId === itemId)?.count ??
    rings.filter((ring) => ring.itemId === itemId).length;

  const cells = selected?.card.cells.filter(({ kind }) => kind !== 'free') ?? [];
  const needs = cells
    .filter(({ itemId }, index) => cells.findIndex((cell) => cell.itemId === itemId) === index)
    .sort((a, b) => Number(b.kind === 'ring') - Number(a.kind === 'ring'))
    .map(({ kind, itemId }) => {
      const count = countOwned(itemId);
      const cell = selected && pickCell(selected.card, selected.filled, itemId);
      return { kind, itemId, count, cell, canUse: count > 0 && cell !== undefined };
    });

  const isBusy = fill.isPending || remove.isPending || claim.isPending;
  const problem = fill.error ?? remove.error ?? claim.error ?? error;
  const clear = () => {
    fill.reset();
    remove.reset();
    claim.reset();
    setPrize('');
    setIsDeleting(false);
  };
  const fillCell = (cell: number) => {
    if (!selected || isBusy) return;
    clear();
    if (selected.card.cells[cell]?.kind === 'ring') setRingCell(cell);
    else fill.mutate({ id: selected.id, cell });
  };
  const wanted = ringCell === undefined ? undefined : selected?.card.cells[ringCell]?.itemId;

  return {
    isLoaded: Boolean(catalog && bingo),
    cards,
    selected,
    select: (id: number) => {
      clear();
      setSelectedId(id);
    },
    needs,
    reward: selected && { ...getGoods(selected.reward.itemId), count: selected.reward.count },
    isComplete: Boolean(selected && isCardComplete(selected.card, selected.filled)),
    getGoods,
    isBusy,
    message: problem ? translateMessage(problem.message) : prize,
    fillCell,
    ringsToUse:
      ringCell === undefined ? undefined : rings.filter(({ itemId }) => itemId === wanted),
    chooseRing: (jewelryId?: number) => {
      if (selected && ringCell !== undefined && jewelryId !== undefined) {
        fill.mutate({ id: selected.id, cell: ringCell, jewelryId });
      }
      setRingCell(undefined);
    },
    claim: () => {
      if (!selected || isBusy) return;
      const { name } = getGoods(selected.reward.itemId);
      clear();
      claim.mutate(selected.id, {
        onSuccess: () => {
          setPrize(t('You got {name}', { name }));
        },
      });
    },
    isDeleting,
    /** Asks first, as nothing on the card comes back. */
    askToDelete: () => {
      clear();
      setIsDeleting(true);
    },
    keep: clear,
    remove: () => {
      if (!selected || isBusy) return;
      clear();
      remove.mutate(selected.id);
    },
  };
};
