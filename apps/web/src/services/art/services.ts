import { DEFAULT_SKIN, isSameDye, PART, pickOutfit, type TDyes, type TSex } from '@taan/game';
import { skipToken, useQuery } from '@tanstack/react-query';

import { loadLook } from '@/game/outfit';
import { paintPicture } from '@/game/paint-picture';
import { API_ENDPOINTS } from '@/services/art/api-path';
import {
  getBingoCatalog,
  getDyes,
  getEquipment,
  getOutfits,
  getWeaponTexts,
} from '@/services/art/api-services';

/** By weapon; undefined while loading, or when they were not converted. */
export const useWeaponTexts = () =>
  useQuery({
    queryKey: [API_ENDPOINTS.WEAPON_TEXTS],
    queryFn: getWeaponTexts,
    staleTime: Infinity,
    retry: false,
  }).data;

const loadImage = async (source: string | HTMLCanvasElement) => {
  if (typeof source !== 'string') return source;
  const image = new Image();
  image.src = source;
  await image.decode();
  return image;
};

/** Everything there is to wear; undefined while loading, or without art. */
export const useOutfits = () =>
  useQuery({
    queryKey: [API_ENDPOINTS.OUTFITS],
    queryFn: getOutfits,
    staleTime: Infinity,
    retry: false,
  }).data;

/** Every color of clothes; undefined while loading, or without art. */
export const useDyes = () =>
  useQuery({
    queryKey: [API_ENDPOINTS.DYES],
    queryFn: getDyes,
    staleTime: Infinity,
    retry: false,
  }).data;

/** The picture of something to wear in the colors someone chose, or else in its own. */
export const useDyedPicture = (picture: string, itemId: number, dyes?: readonly number[]) => {
  const item = useOutfits()?.find(({ id }) => id === itemId);
  const isDyed = item !== undefined && dyes !== undefined && !isSameDye(item, dyes);
  const painted = useQuery({
    queryKey: [picture, dyes],
    queryFn: isDyed
      ? async () => {
          const colors = item.type === PART.head ? dyes : [DEFAULT_SKIN, ...dyes];
          return (await paintPicture(picture, colors)).toDataURL();
        }
      : skipToken,
    staleTime: Infinity,
    retry: false,
  }).data;
  return isDyed && painted ? painted : picture;
};

/** The jewelry, and what things add to a character; undefined while loading, or without art. */
export const useEquipment = () =>
  useQuery({
    queryKey: [API_ENDPOINTS.EQUIPMENT],
    queryFn: getEquipment,
    staleTime: Infinity,
    retry: false,
  }).data;

/** Every bingo card and gem; undefined while loading, or without art. */
export const useBingoCatalog = () =>
  useQuery({
    queryKey: [API_ENDPOINTS.BINGO],
    queryFn: getBingoCatalog,
    staleTime: Infinity,
    retry: false,
  }).data;

/** What a player looks like in `outfit`; undefined while loading, or without art. */
export const useLook = (
  playerId: string,
  outfit?: readonly number[],
  sex?: TSex | null,
  dyes?: TDyes,
) => {
  const outfits = useOutfits();
  return useQuery({
    queryKey: [API_ENDPOINTS.OUTFIT_PARTS, playerId, outfit, sex, dyes],
    queryFn: outfits
      ? () => loadLook(pickOutfit(playerId, outfits, outfit, sex), dyes, loadImage)
      : skipToken,
    staleTime: Infinity,
    retry: false,
  }).data;
};
