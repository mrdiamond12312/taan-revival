import { useMutation, useQuery } from '@tanstack/react-query';

import { notify } from '@/helpers/notify';
import { t } from '@/helpers/translate';
import { FRIENDS_KEY, PLACES_INTERVAL, PLAYER_KEY } from '@/services/friends/api-path';
import {
  addFriend,
  getFriends,
  getPlayerInfo,
  removeFriend,
} from '@/services/friends/api-services';

/** The server says when someone asks, accepts or parts, but not where friends go. */
export const useFriends = (arePlacesShown = false) =>
  useQuery({
    queryKey: FRIENDS_KEY,
    queryFn: getFriends,
    refetchInterval: arePlacesShown && PLACES_INTERVAL,
  });

export const useAddFriend = () =>
  useMutation({
    mutationFn: addFriend,
    onSuccess: (outcome) => {
      notify.success(t(outcome === 'asked' ? 'Asked to be friends' : 'You are friends now'));
    },
  });

export const useRemoveFriend = () => useMutation({ mutationFn: removeFriend });

export const usePlayerInfo = (id: string) =>
  useQuery({ queryKey: [PLAYER_KEY, id], queryFn: () => getPlayerInfo(id), retry: false });
