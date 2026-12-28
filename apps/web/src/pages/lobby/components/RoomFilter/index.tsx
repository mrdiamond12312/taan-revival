import { BUTTONS, getUiUrl } from '@/constants/ui-art';
import { place } from '@/helpers/place';
import { t } from '@/helpers/translate';

type TRoomFilterProps = {
  art: 'filter-map' | 'filter-type' | 'filter-mode';
  label: string;
  left: number;
  value: string;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
};

/** The head of a column of the room list. It stays lit while it hides rooms. */
const RoomFilter: React.FC<TRoomFilterProps> = ({ art, label, left, value, options, onChange }) => {
  const [width, height] = BUTTONS[art];
  return (
    <div style={place(left, 68, width, height)}>
      <select
        aria-label={label}
        title={options.find((option) => option.value === value)?.label ?? label}
        value={value}
        className="game-button block size-full appearance-none text-[0px]"
        style={{
          backgroundImage: `url(${getUiUrl(`button-${art}`)})`,
          ...(value && { backgroundPositionY: 'calc(200% / 3)' }),
        }}
        onChange={(event) => {
          onChange(event.target.value);
        }}
      >
        {[{ value: '', label: t('All') }, ...options].map((option) => (
          <option key={option.value} value={option.value} className="bg-white text-sm text-ink">
            {option.label}
          </option>
        ))}
      </select>
      <span
        aria-hidden
        className="pointer-events-none bg-no-repeat"
        style={{
          ...place(width - 20, 3, 17, 17),
          backgroundImage: `url(${getUiUrl('button-filter-open')})`,
          backgroundSize: '100% 400%',
        }}
      />
    </div>
  );
};

export default RoomFilter;
