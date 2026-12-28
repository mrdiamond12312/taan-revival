import type { TBingoReward } from '@taan/game';
import urlcat from 'urlcat';

import { API_ENDPOINTS } from '@/services/bingo/api-path';
import { requestApi } from '@/services/request';

/** `cardId` is the kind of card, and `id` its own. */
export type TOwnedCard = { id: number; cardId: number; reward: TBingoReward; filled: number[] };
export type TBingo = { cards: TOwnedCard[]; gems: { itemId: number; count: number }[] };
export type TFilling = { id: number; cell: number; jewelryId?: number };

export const getBingo = () => requestApi<TBingo>(API_ENDPOINTS.BINGO);
export const buyCard = (cardId: number) =>
  requestApi<TBingo>(API_ENDPOINTS.CARDS, 'POST', { cardId });
export const buyGems = (itemId: number, count: number) =>
  requestApi<TBingo>(API_ENDPOINTS.GEMS, 'POST', { itemId, count });
export const deleteCard = (id: number) =>
  requestApi<TBingo>(urlcat(API_ENDPOINTS.CARD, { id }), 'DELETE');
export const fillCell = ({ id, ...filling }: TFilling) =>
  requestApi<TBingo>(urlcat(API_ENDPOINTS.CELLS, { id }), 'POST', filling);
export const claimReward = (id: number) =>
  requestApi<TBingo>(urlcat(API_ENDPOINTS.REWARD, { id }), 'POST', {});
