import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { notify } from '@/helpers/notify';
import { t } from '@/helpers/translate';
import { PROFILE_KEY } from '@/services/auth/api-path';
import { PLACES_INTERVAL } from '@/services/friends/api-path';
import { GUILD_KEY } from '@/services/guild/api-path';
import {
  createGuild,
  getGuild,
  inviteMember,
  removeMember,
  setNotice,
  setRole,
} from '@/services/guild/api-services';

/** The server says when anything changes but where the members are. */
export const useGuild = (arePlacesShown = false) =>
  useQuery({
    queryKey: GUILD_KEY,
    queryFn: getGuild,
    refetchInterval: arePlacesShown && PLACES_INTERVAL,
  });

export const useCreateGuild = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: createGuild,
    onSuccess: () => {
      notify.success(t('Your guild is founded'));
      // For the gold that is left.
      return queryClient.invalidateQueries({ queryKey: PROFILE_KEY });
    },
  });
};
export const useInviteMember = () =>
  useMutation({
    mutationFn: inviteMember,
    onSuccess: () => {
      notify.success(t('Asked. Wait for the answer.'));
    },
  });
export const useSetNotice = () => useMutation({ mutationFn: setNotice });
export const useSetRole = () => useMutation({ mutationFn: setRole });
export const useRemoveMember = () => useMutation({ mutationFn: removeMember });
