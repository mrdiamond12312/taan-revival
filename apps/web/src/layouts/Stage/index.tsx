import { Suspense } from 'react';
import { Outlet } from 'react-router';

import LoadingScreen from '@/components/LoadingScreen';
import { t } from '@/helpers/translate';
import Backdrop from '@/layouts/Stage/components/Backdrop';
import LanguageSwitch from '@/layouts/Stage/components/LanguageSwitch';
import MenuMusic from '@/layouts/Stage/components/MenuMusic';

/** The whole window, for the original's screens. */
const StageLayout: React.FC = () => {
  return (
    <main className="relative isolate h-dvh overflow-hidden">
      <Backdrop />
      <MenuMusic />
      <LanguageSwitch />
      <p className="absolute inset-x-0 top-12 m-0 hidden text-center text-sm text-amber-100 pointer-coarse:portrait:block">
        {t('Turn your phone sideways for a larger screen')}
      </p>
      <Suspense fallback={<LoadingScreen />}>
        <Outlet />
      </Suspense>
    </main>
  );
};

export default StageLayout;
