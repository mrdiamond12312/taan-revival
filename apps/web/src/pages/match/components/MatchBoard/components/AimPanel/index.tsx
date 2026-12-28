import { getUiUrl } from '@/constants/ui-art';
import { place } from '@/helpers/place';
import { t } from '@/helpers/translate';
import { useAimPanel } from '@/pages/match/components/MatchBoard/components/AimPanel/hooks/useAimPanel';
import type { TControls } from '@/pages/match/components/MatchBoard/helpers/controls';

type TAimPanelProps = { controls: TControls; turn: number | undefined };

/** The dial and the power bar, on the original's `hud-main` picture. */
const AimPanel: React.FC<TAimPanelProps> = ({ controls, turn }) => {
  const {
    dialRef,
    rangeRef,
    groundRef,
    lastNeedleRef,
    needleRef,
    angleRef,
    gaugeRef,
    fillRef,
    lastFillRef,
    mark,
    onMark,
  } = useAimPanel(controls, turn);
  return (
    <>
      <div
        ref={dialRef}
        role="meter"
        aria-label={t('Angle')}
        aria-valuemin={0}
        aria-valuemax={180}
        style={place(5, 17, 108, 108)}
      >
        <div
          ref={rangeRef}
          className="mask-[radial-gradient(transparent_6px,#000_6px)] rounded-full"
          style={place(4, 4, 100, 100)}
        />
        <img
          ref={groundRef}
          src={getUiUrl('hud-ground')}
          alt=""
          className="origin-top"
          style={place(4, 54, 100, 50)}
        />
        <img
          ref={lastNeedleRef}
          hidden
          src={getUiUrl('hud-needle-last')}
          alt=""
          className="origin-left"
          style={place(54, 52, 48, 4)}
        />
        <img
          ref={needleRef}
          src={getUiUrl('hud-needle')}
          alt=""
          className="origin-left"
          style={place(54, 52, 48, 4)}
        />
        <span ref={angleRef} className="text-center font-bold" style={place(29, 74, 50)} />
      </div>
      <div
        ref={gaugeRef}
        role="meter"
        aria-label={t('Power')}
        aria-valuemin={0}
        aria-valuemax={100}
        style={place(138, 101, 500, 24)}
      >
        <div
          ref={fillRef}
          className="absolute h-full w-0"
          style={{ backgroundImage: `url(${getUiUrl('hud-power')})` }}
        />
        <div
          ref={lastFillRef}
          className="absolute h-full w-0"
          style={{ backgroundImage: `url(${getUiUrl('hud-power-last')})` }}
        />
      </div>
      {/* A button, over which the camera does not scroll. Taller than the bar: the mark's head. */}
      <button
        type="button"
        tabIndex={-1}
        aria-label={t('Mark a power')}
        title={
          mark === undefined ? t('Click to mark a power') : t('Mark: {power}', { power: mark })
        }
        className="cursor-pointer"
        style={place(138, 92, 500, 33)}
        onPointerDown={onMark}
      >
        {mark !== undefined && (
          <img
            src={getUiUrl('hud-power-mark')}
            alt=""
            className="pointer-events-none max-w-none"
            style={{ ...place(0, 0), left: `calc(${mark}% - 10px)` }}
          />
        )}
      </button>
    </>
  );
};

export default AimPanel;
