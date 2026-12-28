import { getLevelProgress } from '@taan/game';

import Digits from '@/components/Digits';
import LevelBadge from '@/components/LevelBadge';
import { getUiUrl } from '@/constants/ui-art';
import { place } from '@/helpers/place';
import { t } from '@/helpers/translate';

type TPlayerProgressProps = { exp: number; gold: number };

/** The badge next to the name, and below it how far the next level and how much gold there is. */
const PlayerProgress: React.FC<TPlayerProgressProps> = ({ exp, gold }) => {
  const { level, progress } = getLevelProgress(exp);
  return (
    <>
      <LevelBadge level={level} style={place(741, 63)} />
      <img src={getUiUrl('text-exp')} alt="" style={place(752, 96)} />
      <progress
        aria-label={t('Experience')}
        value={progress}
        title={`${Math.floor(progress * 100)}%`}
        className="h-2.5 appearance-none overflow-hidden rounded-full border border-amber-950/70 bg-amber-950/30 [&::-moz-progress-bar]:bg-amber-500 [&::-webkit-progress-bar]:bg-transparent [&::-webkit-progress-value]:bg-amber-500"
        style={place(781, 98, 166)}
      />
      <p className="flex items-center gap-2 font-bold" style={place(754, 112, 194)}>
        {t('Gold')} <Digits art="money" value={gold.toLocaleString('en-US')} />
      </p>
    </>
  );
};

export default PlayerProgress;
