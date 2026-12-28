import { Controller } from 'react-hook-form';
import { Navigate } from 'react-router';

import GameScreen from '@/components/GameScreen';
import { place } from '@/helpers/place';
import { t } from '@/helpers/translate';
import InkField from '@/pages/auth/components/InkField';
import LoadingFigure from '@/pages/auth/components/LoadingFigure';
import Scribbles from '@/pages/auth/components/Scribbles';
import { useAuth } from '@/pages/auth/hooks/useAuth';

const Auth: React.FC = () => {
  const { control, canEnter, returnPath, problem, share, onSubmit } = useAuth();
  const isEntering = share !== undefined;

  if (canEnter) return <Navigate replace to={returnPath} />;

  return (
    <GameScreen art="bg-login">
      {isEntering && <LoadingFigure share={share} />}
      <form
        noValidate
        className={`parchment flex flex-col items-center px-8 pt-7 pb-7 transition-opacity duration-300 ${isEntering ? 'pointer-events-none opacity-0' : ''}`}
        style={place(340, 386, 344, 290)}
        onSubmit={(event) => void onSubmit(event)}
      >
        <Scribbles />
        <h1 className="sr-only">{t('Log in')}</h1>
        <div className="flex w-full flex-col gap-3 px-2 pt-2 pb-3">
          <Controller
            name="userName"
            control={control}
            render={({ field, fieldState }) => (
              <InkField
                {...field}
                sign="ID"
                label={t('Login ID')}
                autoFocus
                aria-invalid={fieldState.invalid}
                aria-describedby="authProblem"
                autoComplete="username"
              />
            )}
          />
          <Controller
            name="password"
            control={control}
            render={({ field, fieldState }) => (
              <InkField
                {...field}
                sign="PW"
                label={t('Password')}
                type="password"
                aria-invalid={fieldState.invalid}
                aria-describedby="authProblem"
                autoComplete="current-password"
              />
            )}
          />
        </div>
        <p
          id="authProblem"
          role="status"
          className="my-1 min-h-8 content-center text-center text-xs text-[#8f1409]"
        >
          {problem ?? t('A new ID makes a new account')}
        </p>
        <button
          type="submit"
          className="word-button flex flex-col items-center gap-1 text-xl leading-7"
          disabled={isEntering}
        >
          Login <span className="text-sm">or Register</span>
        </button>
        <p className="mt-auto mb-0 text-center text-xs font-normal">
          {t('To play two accounts at once, open another browser or a private window.')}
        </p>
      </form>
    </GameScreen>
  );
};

export default Auth;
