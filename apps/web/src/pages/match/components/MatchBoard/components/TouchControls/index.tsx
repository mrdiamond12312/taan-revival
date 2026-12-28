import { t } from '@/helpers/translate';
import HoldButton from '@/pages/match/components/MatchBoard/components/HoldButton';
import type { TControl, TControls } from '@/pages/match/components/MatchBoard/helpers/controls';

type TTouchControlsProps = { controls: TControls; isMyTurn: boolean };

const ARROWS: { control: TControl; label: string; symbol: string }[] = [
  { control: 'up', label: t('Aim higher'), symbol: '↑' },
  { control: 'down', label: t('Aim lower'), symbol: '↓' },
  { control: 'left', label: t('Walk left'), symbol: '←' },
  { control: 'right', label: t('Walk right'), symbol: '→' },
];

/**
 * For screens without a keyboard. The original has nothing like it, so others never see it. As large
 * as fingers need, however small the screen is drawn: over its lower panel, or under it all on a
 * phone held upright. Gone while someone writes, whose chat it would cover.
 */
const TouchControls: React.FC<TTouchControlsProps> = ({ controls, isMyTurn }) => {
  const hold = (control: TControl, label: string, symbol: string, className: string) => (
    <HoldButton
      key={control}
      label={label}
      isDisabled={!isMyTurn}
      className={`pointer-events-auto ${className}`}
      onPress={() => {
        controls.press(control);
      }}
      onRelease={() => {
        controls.release(control);
      }}
      onCancel={controls.cancel}
    >
      {symbol}
    </HoldButton>
  );
  return (
    <div className="pointer-events-none absolute inset-x-2 bottom-[calc(136px*var(--ui-scale))] hidden items-end justify-between group-has-[form]/match:invisible pointer-coarse:flex portrait:bottom-4">
      <div className="grid grid-cols-2 gap-1">
        {ARROWS.map(({ control, label, symbol }) => hold(control, label, symbol, 'size-14'))}
      </div>
      {hold('fire', t('Hold to charge, let go to shoot'), '●', 'size-20 text-red-500')}
    </div>
  );
};

export default TouchControls;
