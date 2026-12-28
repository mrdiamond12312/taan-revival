import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { notify } from '@/helpers/notify';
import { t } from '@/helpers/translate';
import { PROFILE_KEY } from '@/services/auth/api-path';
import { MAIL_KEY } from '@/services/mail/api-path';
import { deleteLetter, getLetters, readLetter, sendLetter } from '@/services/mail/api-services';

/** The server says when a letter comes. */
export const useLetters = () => useQuery({ queryKey: MAIL_KEY, queryFn: getLetters });

export const useSendLetter = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: sendLetter,
    onSuccess: () => {
      notify.success(t('Your letter is on its way'));
      // For the gold that is left.
      return queryClient.invalidateQueries({ queryKey: PROFILE_KEY });
    },
  });
};

const useLetterChange = (change: (id: number) => Promise<null>) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: change,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: MAIL_KEY }),
  });
};
export const useReadLetter = () => useLetterChange(readLetter);
export const useDeleteLetter = () => useLetterChange(deleteLetter);
