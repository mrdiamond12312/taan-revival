import GameButton from '@/components/GameButton';
import { t } from '@/helpers/translate';
import type { TDirection } from '@/pages/match/components/MatchBoard/components/DirectionPad/helpers/get-direction';
import { useDirectionPad } from '@/pages/match/components/MatchBoard/components/DirectionPad/hooks/useDirectionPad';
import type { TControls } from '@/pages/match/components/MatchBoard/helpers/controls';

type TDirectionPadProps = { controls: TControls; canAim: boolean };

const ARROWS: { direction: TDirection; label: string; className: string }[] = [
  {
    direction: 'up',
    label: t('Aim higher'),
    className: 'top-2 left-1/2 -translate-x-1/2 -rotate-90',
  },
  {
    direction: 'down',
    label: t('Aim lower'),
    className: 'bottom-2 left-1/2 -translate-x-1/2 rotate-90',
  },
  {
    direction: 'left',
    label: t('Walk left'),
    className: 'top-1/2 left-2 -translate-y-1/2 rotate-180',
  },
  { direction: 'right', label: t('Walk right'), className: 'top-1/2 right-2 -translate-y-1/2' },
];

/**
 * One round pad for walking and aiming, to use without looking: a finger can land anywhere on it and
 * slide from one arrow to the next. Once one is dead, the map under it can be dragged.
 */
const DirectionPad: React.FC<TDirectionPadProps> = ({ controls, canAim }) => {
  const { direction: pressed, ...handlers } = useDirectionPad(controls);
  return (
    <div
      className={`relative dial size-36 touch-none ${canAim ? 'pointer-events-auto' : 'opacity-40'}`}
      onContextMenu={(event) => {
        event.preventDefault();
      }}
      {...handlers}
    >
      {ARROWS.map(({ direction, label, className }) => (
        <GameButton
          key={direction}
          // The original's arrow to the right, turned. The pad takes the finger, not the arrow.
          art="next-difficulty"
          label={label}
          aria-pressed={direction === pressed}
          disabled={!canAim}
          tabIndex={-1}
          className={`pointer-events-none absolute ${className}`}
          style={{ width: 44, height: 44 }}
        />
      ))}
    </div>
  );
};

export default DirectionPad;
