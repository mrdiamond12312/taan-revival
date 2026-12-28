import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useLocation } from 'react-router';

import { getReturnPath } from '@/pages/auth/helpers/get-return-path';
import { loadLobby } from '@/pages/auth/helpers/load-lobby';
import { useAuthResolver } from '@/pages/auth/hooks/useAuthResolver';
import { useProfile, useSignIn } from '@/services/auth/services';

/** Of the loading, which is for the login itself. */
const LOGIN_SHARE = 0.2;
/** The figure takes half a second to fill up, and is then seen full for a moment. */
const FULL_TIME = 900;

export const useAuth = () => {
  const { state } = useLocation() as { state: unknown };
  const profile = useProfile();
  const signIn = useSignIn();
  /** From 0 to 1 while entering. */
  const [share, setShare] = useState<number>();
  const { control, handleSubmit, formState } = useForm({
    resolver: useAuthResolver(),
    defaultValues: { userName: '', password: '' },
  });

  return {
    control,
    share,
    canEnter: Boolean(profile.data) && share === undefined,
    returnPath: getReturnPath(state),
    problem:
      formState.errors.userName?.message ??
      formState.errors.password?.message ??
      signIn.error?.message,
    onSubmit: handleSubmit(async (credentials) => {
      setShare(0);
      try {
        await signIn.mutateAsync(credentials);
        setShare(LOGIN_SHARE);
        await loadLobby((loaded) => {
          setShare(LOGIN_SHARE + loaded * (1 - LOGIN_SHARE));
        });
        await new Promise((resolve) => setTimeout(resolve, FULL_TIME));
      } catch {
        // `problem` says why.
      } finally {
        setShare(undefined);
      }
    }),
  };
};
