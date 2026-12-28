import type { TAbility, TDyes, TOutfit } from '@taan/game';
import urlcat from 'urlcat';

import type { TProfile } from '@/services/auth/api-services';
import { requestApi } from '@/services/request';
import { API_ENDPOINTS } from '@/services/wardrobe/api-path';

/** `itemId` is the kind of ring, and `id` its own. */
export type TOwnedJewelry = {
  id: number;
  itemId: number;
  abilities: TAbility[];
  isWorn: boolean;
  /** Null for good. */
  expiresAt: string | null;
};
/** Clothes by id. */
export type TWardrobe = {
  owned: number[];
  worn: number[];
  dyes: TDyes;
  /** When those run out that are not the player's for good. */
  expires: Partial<Record<number, string>>;
  jewelry: TOwnedJewelry[];
};

export const getShop = () => requestApi<TOutfit[]>(API_ENDPOINTS.SHOP);
export const getWardrobe = () => requestApi<TWardrobe>(API_ENDPOINTS.WARDROBE);

export const wear = (change: { itemId: number; isWorn: boolean }) =>
  requestApi<TWardrobe>(API_ENDPOINTS.WEAR, 'POST', change);
export const wearJewelry = ({ id, isWorn }: { id: number; isWorn: boolean }) =>
  requestApi<TWardrobe>(urlcat(API_ENDPOINTS.WEAR_JEWELRY, { id }), 'POST', { isWorn });

/** Without `days` it is for good. */
export type TOrder = { itemId: number; days?: number | undefined; dyes?: number[] | undefined };
export const buyOutfit = async (order: TOrder, isWorn: boolean) => {
  await requestApi<TWardrobe>(API_ENDPOINTS.PURCHASES, 'POST', order);
  if (isWorn) await wear({ itemId: order.itemId, isWorn });
};
export const give = (gift: TOrder & { to: string }) =>
  requestApi<TProfile>(API_ENDPOINTS.GIFTS, 'POST', gift);
export const exchange = (silver: number) =>
  requestApi<TProfile>(API_ENDPOINTS.SILVER, 'POST', { silver });
export const buyJewelry = async (order: TOrder, isWorn: boolean) => {
  const wardrobe = await requestApi<TWardrobe>(API_ENDPOINTS.JEWELRY_PURCHASES, 'POST', order);
  const bought = wardrobe.jewelry.find((piece) => piece.itemId === order.itemId);
  if (isWorn && bought) await wearJewelry({ id: bought.id, isWorn });
};
