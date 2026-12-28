import GameButton from '@/components/GameButton';
import GameDialog from '@/components/GameDialog';
import OptionSlider from '@/components/OptionsDialog/components/OptionSlider';
import { useFullscreen } from '@/components/OptionsDialog/hooks/useFullscreen';
import { getUiUrl } from '@/constants/ui-art';
import { place } from '@/helpers/place';
import { changeSettings, getSettings, MAX_RULER_PARTS } from '@/helpers/settings';
import { language, t } from '@/helpers/translate';
import { useSettings } from '@/hooks/useSettings';

const WIDTH = 236;
const HEIGHT = 420;
const HEADER = 22;
/** Into how many steps a part of the ruler can be divided: those that are easy to read. */
const RULER_STEPS = [1, 2, 4, 5, 10];

/** Pieces of the original's window keep their corners however large it is. */
const stretch = (art: 'option-header' | 'option-body', edges: string) => ({
  borderImage: `url(${getUiUrl(art)}) ${edges} fill / ${edges
    .split(' ')
    .map((edge) => `${edge}px`)
    .join(' ')}`,
});

/** The original's options, without those for videos: there are none here. */
const OptionsDialog: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const settings = useSettings();
  const { isFitted, music, isMusicMuted, sound, isSoundMuted, scrollSpeed } = settings;
  const { isFullscreen, toggleFullscreen } = useFullscreen();

  const title = (text: string, top: number) => (
    <h3 className="m-0 text-center text-sm" style={place(0, top, WIDTH)}>
      <span
        className="inline-block bg-center bg-no-repeat px-5"
        style={{ backgroundImage: `url(${getUiUrl('option-title')})` }}
      >
        {text}
      </span>
    </h3>
  );
  const line = (top: number) => (
    <img src={getUiUrl('option-line')} alt="" style={place(6, top, WIDTH - 12, 2)} />
  );
  const check = (label: string, isOn: boolean, top: number, onToggle: () => void) => (
    <>
      <span aria-hidden className="text-right" style={place(20, top, 172)}>
        {label}
      </span>
      <GameButton
        art="option-check"
        label={label}
        aria-pressed={isOn}
        style={place(198, top)}
        onClick={onToggle}
      />
    </>
  );

  return (
    <GameDialog label={t('Options')} width={WIDTH} height={HEIGHT} onClose={onClose}>
      <div className="absolute inset-0 text-white [text-shadow:0_0_3px_#000,0_1px_2px_#000]">
        <div style={{ ...place(0, 0, WIDTH, HEADER), ...stretch('option-header', '8 10 2 10') }} />
        <div
          style={{
            ...place(0, HEADER, WIDTH, HEIGHT - HEADER),
            ...stretch('option-body', '1 10 10 10'),
          }}
        />
        <h2 className="m-0 text-center text-sm" style={place(0, 2, WIDTH)}>
          {t('Options')}
        </h2>
        <GameButton art="close" label={t('Close')} style={place(214, 2)} onClick={onClose} />

        {title(t('Screen'), 28)}
        <label htmlFor="screen-size" style={place(14, 52)}>
          {t('Size')}
        </label>
        <select
          id="screen-size"
          value={isFitted ? 'fit' : 'original'}
          className="cursor-pointer bg-neutral-800/80 px-1 text-white"
          style={place(78, 50, 144, 21)}
          onChange={(event) => {
            changeSettings({ isFitted: event.target.value === 'fit' });
          }}
        >
          <option value="original">1024 x 768</option>
          <option value="fit">{t('Fit the window')}</option>
        </select>
        {/* An iPhone has none for pages. */}
        {document.fullscreenEnabled && check(t('Full screen'), isFullscreen, 76, toggleFullscreen)}
        {line(102)}

        {title(t('Music'), 108)}
        <OptionSlider
          label={t('Music')}
          value={music}
          top={132}
          onChange={(value) => {
            changeSettings({ music: value });
          }}
        />
        {check(t('Silent'), isMusicMuted, 149, () => {
          changeSettings({ isMusicMuted: !isMusicMuted });
        })}
        {line(175)}

        {title(t('Sound'), 181)}
        <OptionSlider
          label={t('Sound')}
          value={sound}
          top={205}
          onChange={(value) => {
            changeSettings({ sound: value });
          }}
        />
        {check(t('Silent'), isSoundMuted, 222, () => {
          changeSettings({ isSoundMuted: !isSoundMuted });
        })}
        {line(248)}

        {title(t('Scroll speed'), 254)}
        <OptionSlider
          label={t('Scroll speed')}
          value={scrollSpeed}
          min={1}
          top={278}
          onChange={(value) => {
            changeSettings({ scrollSpeed: value });
          }}
        />
        {line(300)}

        {title(t('Ruler'), 306)}
        {check(t('Show in a match'), settings.isRulerShown, 330, () => {
          changeSettings({ isRulerShown: !settings.isRulerShown });
        })}
        <label htmlFor="ruler-parts" style={place(14, 356)}>
          {t('Parts')}
        </label>
        <input
          id="ruler-parts"
          type="number"
          min={1}
          max={MAX_RULER_PARTS}
          defaultValue={settings.rulerParts}
          className="bg-neutral-800/80 px-1 text-white"
          style={place(68, 354, 48, 21)}
          onChange={({ target }) => {
            if (target.value && target.validity.valid) {
              changeSettings({ rulerParts: target.valueAsNumber });
            }
          }}
          onBlur={({ target }) => {
            target.value = String(getSettings().rulerParts);
          }}
        />
        <label htmlFor="ruler-steps" style={place(126, 356)}>
          {t('Step')}
        </label>
        <select
          id="ruler-steps"
          value={settings.rulerSteps}
          className="cursor-pointer bg-neutral-800/80 px-1 text-white"
          style={place(166, 354, 56, 21)}
          onChange={(event) => {
            changeSettings({ rulerSteps: Number(event.target.value) });
          }}
        >
          {RULER_STEPS.map((steps) => (
            <option key={steps} value={steps}>
              {(1 / steps).toLocaleString(language)}
            </option>
          ))}
        </select>
        {line(380)}
        <button
          type="button"
          className="cursor-pointer hover:brightness-150"
          style={{
            ...place(170, 392, 56, 18),
            backgroundImage: `url(${getUiUrl('option-button')})`,
          }}
          onClick={onClose}
        >
          {t('Done')}
        </button>
      </div>
    </GameDialog>
  );
};

export default OptionsDialog;
