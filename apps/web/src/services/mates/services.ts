import { useMutation, useQuery } from '@tanstack/react-query';

import { notify } from '@/helpers/notify';
import { t } from '@/helpers/translate';
import { PLACES_INTERVAL } from '@/services/friends/api-path';
import { MATES_KEY } from '@/services/mates/api-path';
import { getMates, inviteMate, removeMate, setSoulBonus } from '@/services/mates/api-services';

/** The server says when anything changes but where the mates are. */
export const useMates = () =>
  useQuery({ queryKey: MATES_KEY, queryFn: getMates, refetchInterval: PLACES_INTERVAL });

export const useInviteMate = () =>
  useMutation({
    mutationFn: inviteMate,
    onSuccess: () => {
      notify.success(t('Asked. Wait for the answer.'));
    },
  });
export const useRemoveMate = () => useMutation({ mutationFn: removeMate });
export const useSetSoulBonus = () => useMutation({ mutationFn: setSoulBonus });
