import { t } from '@/helpers/translate';
import HoldButton from '@/pages/match/components/MatchBoard/components/HoldButton';
import type { TControl, TControls } from '@/pages/match/components/MatchBoard/helpers/controls';

type TTouchControlsProps = { controls: TControls; isMyTurn: boolean };

const BUTTONS: { control: TControl; label: string; symbol: string }[] = [
  { control: 'left', label: t('Walk left'), symbol: '←' },
  { control: 'right', label: t('Walk right'), symbol: '→' },
  { control: 'up', label: t('Aim higher'), symbol: '↑' },
  { control: 'down', label: t('Aim lower'), symbol: '↓' },
  { control: 'fire', label: t('Hold to charge, let go to shoot'), symbol: '●' },
];

/** For screens without a keyboard. The original has nothing like it, so others never see it. */
const TouchControls: React.FC<TTouchControlsProps> = ({ controls, isMyTurn }) => {
  return (
    <div className="absolute inset-x-0 bottom-[140px] hidden justify-center gap-2 pointer-coarse:flex">
      {BUTTONS.map(({ control, label, symbol }) => (
        <HoldButton
          key={control}
          label={label}
          isDisabled={!isMyTurn}
          className={control === 'fire' ? 'text-red-500' : ''}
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
      ))}
    </div>
  );
};

export default TouchControls;
