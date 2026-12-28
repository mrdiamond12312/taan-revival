import { useLocation } from 'react-router';

import { PATH } from '@/constants/path';
import { language, setLanguage } from '@/helpers/translate';

const PATHS: string[] = [PATH.LOGIN, PATH.LOBBY];

/** Only where loading the page again interrupts nothing. The words in the pictures stay as they are. */
const LanguageSwitch: React.FC = () => {
  if (!PATHS.includes(useLocation().pathname)) return null;
  const isVietnamese = language === 'vi';
  return (
    <button
      type="button"
      lang={isVietnamese ? 'en' : 'vi'}
      className="fixed top-2 right-2 z-10 cursor-pointer rounded bg-black/50 px-2 py-1 text-sm text-amber-100 hover:bg-black/75"
      onClick={() => {
        setLanguage(isVietnamese ? 'en' : 'vi');
      }}
    >
      {isVietnamese ? 'English' : 'Tiếng Việt'}
    </button>
  );
};

export default LanguageSwitch;
