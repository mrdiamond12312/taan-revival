import GameButton from '@/components/GameButton';
import { getUiUrl } from '@/constants/ui-art';
import { place } from '@/helpers/place';
import { MAX_STEP } from '@/helpers/settings';
import { t } from '@/helpers/translate';

type TOptionSliderProps = {
  label: string;
  value: number;
  top: number;
  /** The lowest it goes. */
  min?: number;
  onChange: (value: number) => void;
};

const BAR = { left: 30, width: 169 };

const OptionSlider: React.FC<TOptionSliderProps> = ({ label, value, top, min = 0, onChange }) => {
  const middle = BAR.left + ((value - min) / (MAX_STEP - min)) * (BAR.width - 17) + 8;
  return (
    <>
      <GameButton
        art="option-less"
        label={`${label}: ${t('less')}`}
        disabled={value <= min}
        style={place(BAR.left - 12, top)}
        onClick={() => {
          onChange(value - 1);
        }}
      />
      <img src={getUiUrl('option-bar')} alt="" style={place(BAR.left, top)} />
      <img src={getUiUrl('option-knob')} alt="" style={place(middle - 10, top, 20, 11)} />
      <input
        type="range"
        aria-label={label}
        min={min}
        max={MAX_STEP}
        value={value}
        className="cursor-pointer opacity-0"
        style={place(BAR.left, top - 4, BAR.width, 19)}
        onChange={(event) => {
          onChange(Number(event.target.value));
        }}
      />
      <GameButton
        art="option-more"
        label={`${label}: ${t('more')}`}
        disabled={value >= MAX_STEP}
        style={place(BAR.left + BAR.width + 2, top)}
        onClick={() => {
          onChange(value + 1);
        }}
      />
    </>
  );
};

export default OptionSlider;
