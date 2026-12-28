import { Link } from 'react-router';

import { PATH } from '@/constants/path';
import { t } from '@/helpers/translate';

const NotFound: React.FC = () => {
  return (
    <div className="parchment relative mx-auto mt-16 flex w-80 flex-col items-center gap-4 p-10">
      <h1 className="m-0 text-xl font-bold">{t('Page not found')}</h1>
      <Link to={PATH.HOMEPAGE} className="word-button">
        {t('Go to homepage')}
      </Link>
    </div>
  );
};

export default NotFound;
