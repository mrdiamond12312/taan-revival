import { Spin } from 'antd';
import { Suspense } from 'react';
import { Link, Outlet } from 'react-router';

import { PATH } from '@/constants/path';
import { t } from '@/helpers/translate';
import AccountMenu from '@/layouts/Main/components/AccountMenu';

const MainLayout: React.FC = () => {
  return (
    <div className="flex h-screen flex-col">
      <header className="flex h-14 shrink-0 items-center gap-6 border-b-2 border-[#a9743a] bg-leather px-6">
        <Link to={PATH.HOMEPAGE} className="text-heading-5 text-amber-100">
          TAAN Web
        </Link>
        <nav className="flex gap-4">
          <Link to={PATH.LOBBY} className="text-amber-100">
            {t('Play')}
          </Link>
          <Link to={PATH.MAPS} className="text-amber-100">
            {t('Maps')}
          </Link>
        </nav>
        <AccountMenu />
      </header>
      <main className="min-h-0 flex-1 bg-[#f8e6ba] text-ink">
        <Suspense fallback={<Spin className="mt-12 w-full" />}>
          <Outlet />
        </Suspense>
      </main>
    </div>
  );
};

export default MainLayout;
