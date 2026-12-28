import { Alert } from 'antd';
import { lazy } from 'react';
import { Navigate, useLocation } from 'react-router';

import LoadingScreen from '@/components/LoadingScreen';
import { PATH } from '@/constants/path';
import { loadArt } from '@/helpers/load-art';
import { t, translateMessage } from '@/helpers/translate';
import { useProfile } from '@/services/auth/services';

const Character = lazy(() => import('@/pages/character'));
/** After all pictures, also for someone who was still logged in. */
const Connection = lazy(async () => {
  const [page] = await Promise.all([import('@/layouts/Game/components/Connection'), loadArt()]);
  return page;
});

/**
 * For signed-in players only. Everyone else goes to the login page, and comes back after it.
 * Whoever has no character yet makes one before anything else.
 */
const GameLayout: React.FC = () => {
  const { data: profile, error, refetch } = useProfile();
  const { pathname } = useLocation();

  if (profile) return profile.name === null ? <Character profile={profile} /> : <Connection />;
  if (profile === null) return <Navigate replace to={PATH.LOGIN} state={{ from: pathname }} />;
  if (error) {
    return (
      <Alert
        type="error"
        showIcon
        title={translateMessage(error.message)}
        action={
          <button type="button" className="word-button" onClick={() => void refetch()}>
            {t('Try again')}
          </button>
        }
      />
    );
  }
  return <LoadingScreen />;
};

export default GameLayout;
