import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { PROFILE_KEY } from '@/services/auth/api-path';
import { createCharacter, getProfile, login, logout } from '@/services/auth/api-services';
import { SESSION_KEY } from '@/services/session/services';

export const useProfile = () => useQuery({ queryKey: PROFILE_KEY, queryFn: getProfile, retry: 1 });

export const useSignIn = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: login,
    meta: { isErrorShown: true },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: PROFILE_KEY }),
  });
};

export const useCreateCharacter = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: createCharacter,
    meta: { isErrorShown: true },
    onSuccess: (profile) => {
      queryClient.setQueryData(PROFILE_KEY, profile);
    },
  });
};

export const useLogout = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: logout,
    onSuccess: () => {
      queryClient.setQueryData(PROFILE_KEY, null);
      queryClient.removeQueries({ queryKey: SESSION_KEY });
    },
  });
};
