import { t } from '@/helpers/translate';
import DirectionPad from '@/pages/match/components/MatchBoard/components/DirectionPad';
import HoldButton from '@/pages/match/components/MatchBoard/components/HoldButton';
import type { TControls } from '@/pages/match/components/MatchBoard/helpers/controls';

type TTouchControlsProps = { controls: TControls; isMyTurn: boolean; canAim: boolean };

/**
 * For screens without a keyboard. The original has nothing like it, so others never see it. As large
 * as fingers need, however small the screen is drawn; `placeControls` says how high. Gone while
 * someone writes, whose chat it would cover.
 */
const TouchControls: React.FC<TTouchControlsProps> = ({ controls, isMyTurn, canAim }) => (
  <div className="pointer-events-none absolute inset-x-3 bottom-(--touch-bottom) hidden items-end justify-between group-has-[form]/match:invisible pointer-coarse:flex">
    <DirectionPad controls={controls} canAim={canAim} />
    <HoldButton
      label={t('Hold to charge, let go to shoot')}
      isDisabled={!isMyTurn}
      className="pointer-events-auto grid size-22 place-items-center"
      onPress={() => {
        controls.press('fire');
      }}
      onRelease={() => {
        controls.release('fire');
      }}
      onCancel={controls.cancel}
    >
      {/* A glossy ball in the red of the original's round buttons. */}
      <span className="size-14 rounded-full border-2 border-[#5a0f14] bg-[radial-gradient(circle_at_35%_25%,#ffd9d9,#ff6b6b_30%,#e0303c_70%)]" />
    </HoldButton>
  </div>
);

export default TouchControls;
