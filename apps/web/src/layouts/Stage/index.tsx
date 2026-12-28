import { Suspense } from 'react';
import { Outlet } from 'react-router';

import LoadingScreen from '@/components/LoadingScreen';
import Backdrop from '@/layouts/Stage/components/Backdrop';
import LanguageSwitch from '@/layouts/Stage/components/LanguageSwitch';
import MenuMusic from '@/layouts/Stage/components/MenuMusic';

/** The whole window, for the original's screens. */
const StageLayout: React.FC = () => {
  return (
    <main className="relative isolate h-screen overflow-hidden">
      <Backdrop />
      <MenuMusic />
      <LanguageSwitch />
      <Suspense fallback={<LoadingScreen />}>
        <Outlet />
      </Suspense>
    </main>
  );
};

export default StageLayout;
