import { getUiUrl } from '@/constants/ui-art';
import { place } from '@/helpers/place';
import { t } from '@/helpers/translate';

/** Where the figure is in its picture, in percent of the height. */
const TOP = 7;
const FEET = 97;

/** The figure on the cover fills up from its feet. `share` goes from 0 to 1. */
const LoadingFigure: React.FC<{ share: number }> = ({ share }) => {
  const percent = Math.round(share * 100);
  return (
    <div
      role="progressbar"
      aria-label={t('Loading')}
      aria-valuenow={percent}
      style={place(384, 362, 296, 324)}
    >
      <div
        className="absolute inset-0 transition-[clip-path] duration-500 ease-out"
        style={{
          backgroundImage: `url(${getUiUrl('login-figure')})`,
          clipPath: `inset(${TOP + (1 - share) * (FEET - TOP)}% 0 0 0)`,
        }}
      />
      <span className="absolute inset-x-0 top-24 text-center text-3xl font-bold text-[#ffe9a8] [text-shadow:0_0_4px_#3a1405,0_2px_3px_#3a1405]">
        {percent}%
      </span>
    </div>
  );
};

export default LoadingFigure;
