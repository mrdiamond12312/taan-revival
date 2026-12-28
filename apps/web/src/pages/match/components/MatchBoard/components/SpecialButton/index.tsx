import { getUiUrl } from '@/constants/ui-art';
import { place } from '@/helpers/place';
import { getSpecialButtonUrl } from '@/services/art/api-services';

type TSpecialButtonProps = {
  weaponId: string;
  /** Fully charged, whoever's turn it is. */
  isReady: boolean;
  isDisabled: boolean;
  onUse: () => void;
};

/** What burns around it and runs along the gauge, as in the original's `special_button_effect_able`. */
const LIGHTS = [
  { art: 'special-fire', style: place(802, 32, 128, 128) },
  { art: 'special-halo', style: place(836, 66, 60, 60) },
  { art: 'special-arc', style: place(870, 20, 64, 64) },
] as const;

/** Lights up once the special shot is charged. */
const SpecialButton: React.FC<TSpecialButtonProps> = (props) => {
  const { weaponId, isReady, isDisabled, onUse } = props;
  const label = 'Special shot (X)';
  return (
    <>
      <button
        type="button"
        aria-label={label}
        title={label}
        disabled={isDisabled}
        data-ready={isReady || undefined}
        className="special-button"
        style={{
          ...place(840, 71, 52, 51),
          backgroundImage: `url(${getSpecialButtonUrl(weaponId)})`,
        }}
        onClick={onUse}
      />
      {isReady &&
        LIGHTS.map(({ art, style }) => (
          <span
            key={art}
            aria-hidden
            className={`hud-light ${art}`}
            style={{ ...style, backgroundImage: `url(${getUiUrl(art)})` }}
          />
        ))}
    </>
  );
};

export default SpecialButton;
