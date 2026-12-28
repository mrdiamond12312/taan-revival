import { getUiUrl } from '@/constants/ui-art';
import { getBadge } from '@/helpers/get-badge';
import { t } from '@/helpers/translate';

/** With room for the wings of the high levels. */
const SIZE = { width: 72, height: 60, margin: -8 };

type TLevelBadgeProps = { level: number; style: React.CSSProperties };

/** The animal a level is, from an egg to a dragon. */
const LevelBadge: React.FC<TLevelBadgeProps> = ({ level, style }) => (
  <span
    role="img"
    aria-label={t('Level {level}', { level })}
    title={t('Level {level}', { level })}
    // Still for whoever asked their system for less movement.
    className="motion-safe:bg-none!"
    style={{
      ...style,
      ...SIZE,
      backgroundImage: `url(${getUiUrl('levels')})`,
      backgroundPositionX: -(getBadge(level) - 1) * SIZE.width,
    }}
  >
    <img src={getUiUrl(`levels/${getBadge(level)}`)} alt="" className="motion-reduce:hidden" />
  </span>
);

export default LevelBadge;
