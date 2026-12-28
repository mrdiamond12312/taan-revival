import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { PROFILE_KEY } from '@/services/auth/api-path';
import { useProfile } from '@/services/auth/services';
import { API_ENDPOINTS as BINGO_ENDPOINTS } from '@/services/bingo/api-path';
import { buyCard, buyGems } from '@/services/bingo/api-services';
import { sendChat } from '@/services/chat/api-services';
import { API_ENDPOINTS } from '@/services/wardrobe/api-path';
import {
  buyJewelry,
  buyOutfit,
  exchange,
  getShop,
  getWardrobe,
  give,
  type TWardrobe,
  wear,
  wearJewelry,
} from '@/services/wardrobe/api-services';

export const useShop = () =>
  useQuery({ queryKey: [API_ENDPOINTS.SHOP], queryFn: getShop, staleTime: Infinity });

const getWardrobeKey = (userId: unknown) => [API_ENDPOINTS.WARDROBE, userId];

const HOUR = 3_600_000;
/** The server takes away what has run out when it is asked. A timer cannot wait for weeks. */
const getTimeToExpiry = (wardrobe?: TWardrobe): number | false => {
  const times = [
    ...Object.values(wardrobe?.expires ?? {}),
    ...(wardrobe?.jewelry ?? []).map(({ expiresAt }) => expiresAt),
  ].flatMap((time) => (time ? Date.parse(time) - Date.now() : []));
  return times.length > 0 && Math.max(1000, Math.min(HOUR, ...times));
};

/** What the player owns and wears. */
export const useWardrobe = () => {
  const userId = useProfile().data?.id;
  return useQuery({
    queryKey: getWardrobeKey(userId),
    queryFn: getWardrobe,
    enabled: userId !== undefined,
    refetchInterval: ({ state }) => getTimeToExpiry(state.data),
  });
};

export type TPurchase = {
  /** Its own among all that the shop has. */
  key: string;
  kind: 'outfit' | 'jewelry' | 'gem' | 'card';
  id: number;
  /** Of gems. */
  count: number;
  isWorn: boolean;
  /** Of clothes and jewelry; without it they are for good. */
  days?: number | undefined;
  /** Of clothes, when the player chose them. */
  dyes?: number[] | undefined;
};
const buy = async ({ kind, id, count, isWorn, days, dyes }: TPurchase): Promise<void> => {
  switch (kind) {
    case 'outfit':
      return buyOutfit({ itemId: id, days, dyes }, isWorn);
    case 'jewelry':
      return buyJewelry({ itemId: id, days }, isWorn);
    case 'gem':
      await buyGems(id, count);
      return;
    case 'card':
      await buyCard(id);
  }
};

type TThings<T> = {
  things: readonly T[];
  /** Each as soon as it is paid: a later one may fail. */
  onDone: (thing: T) => void;
};

/** Even a failure may have bought something. Rubies come with clothes. */
const useRefreshBelongings = () => {
  const queryClient = useQueryClient();
  return () =>
    Promise.all(
      [PROFILE_KEY, [API_ENDPOINTS.WARDROBE], [BINGO_ENDPOINTS.BINGO]].map((queryKey) =>
        queryClient.invalidateQueries({ queryKey }),
      ),
    );
};

export const useBuy = () =>
  useMutation({
    mutationFn: async ({ things, onDone }: TThings<TPurchase>) => {
      for (const thing of things) {
        await buy(thing);
        onDone(thing);
      }
    },
    meta: { isErrorShown: true },
    onSettled: useRefreshBelongings(),
  });

/** Clothes and jewelry for another player, with a few words. */
export const useGive = () =>
  useMutation({
    mutationFn: async ({
      to,
      text,
      things,
      onDone,
    }: TThings<TPurchase> & { to: string; text: string }) => {
      for (const thing of things) {
        await give({ to, itemId: thing.id, days: thing.days, dyes: thing.dyes });
        onDone(thing);
      }
      // shortcut: the words are lost on someone who is away; keep them once there is a mailbox.
      if (text) await sendChat({ to, text }).catch(() => undefined);
    },
    meta: { isErrorShown: true },
    onSettled: useRefreshBelongings(),
  });

/** Asks another player for something, in a whisper. */
export const useAsk = () => useMutation({ mutationFn: sendChat, meta: { isErrorShown: true } });

/** Gold for silver. */
export const useExchange = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: exchange,
    meta: { isErrorShown: true },
    onSuccess: (profile) => {
      queryClient.setQueryData(PROFILE_KEY, profile);
    },
  });
};

const useWardrobeChange = <T>(change: (body: T) => Promise<TWardrobe>) => {
  const queryClient = useQueryClient();
  const userId = useProfile().data?.id;
  return useMutation({
    mutationFn: change,
    meta: { isErrorShown: true },
    onSuccess: (wardrobe) => {
      queryClient.setQueryData(getWardrobeKey(userId), wardrobe);
    },
  });
};
export const useWear = () => useWardrobeChange(wear);
export const useWearJewelry = () => useWardrobeChange(wearJewelry);
