import { RULER_HEIGHT, SCREEN } from '@/helpers/fit-ui';
import { t } from '@/helpers/translate';
import { useSettings } from '@/hooks/useSettings';
import { getTicks } from '@/pages/match/components/MatchBoard/components/Ruler/helpers/get-ticks';

const TICK_HEIGHTS = { part: 14, half: 10, step: 6 };

/** Hangs under the screen, as wide as it, for measuring distances. The original has none. */
const Ruler: React.FC = () => {
  const { rulerParts, rulerSteps } = useSettings();
  return (
    <svg
      role="img"
      aria-label={t('Ruler')}
      width={SCREEN.width}
      height={RULER_HEIGHT}
      className="pointer-events-none absolute left-1/2 origin-top -translate-x-1/2 scale-(--ui-scale) bg-linear-to-b from-[#f3dca6] to-[#c79a58] text-xs font-bold text-ink"
      style={{ top: 'calc(50% + var(--screen-height) / 2 * var(--ui-scale))' }}
    >
      {getTicks(rulerParts, rulerSteps).map(({ at, value, kind }) => {
        // The lines at the ends would be cut in half.
        const x = Math.min(Math.max(at * SCREEN.width, 0.5), SCREEN.width - 0.5);
        return (
          <g key={at}>
            <line x1={x} x2={x} y2={TICK_HEIGHTS[kind]} stroke="currentColor" />
            {kind === 'part' && (
              <text
                x={at === 0 ? 3 : at === 1 ? SCREEN.width - 3 : x}
                y={27}
                textAnchor={at === 0 ? 'start' : at === 1 ? 'end' : 'middle'}
                fill="currentColor"
              >
                {value}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
};

export default Ruler;
