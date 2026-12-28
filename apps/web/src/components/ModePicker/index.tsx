import type { TMode } from '@taan/game';

import GameButton from '@/components/GameButton';
import { MODE_LABELS } from '@/constants/modes';
import { place } from '@/helpers/place';
import { t } from '@/helpers/translate';

type TModePickerProps = {
  mode: TMode;
  onSelect: (mode: TMode) => void;
  left: number;
  top: number;
};

/** In the original's order. */
const CHOICES = [
  { mode: 'item', art: 'mode-item' },
  { mode: 'captain', art: 'mode-captain-item' },
  { mode: 'notem', art: 'mode-notem' },
  { mode: 'cap-notem', art: 'mode-captain-notem' },
] as const;
const STEP = 63;

/** The ways to play team against team. A mission is always with items. */
const ModePicker: React.FC<TModePickerProps> = ({ mode, onSelect, left, top }) => {
  const isMission = mode === 'mission';
  const current = isMission ? 'item' : mode;
  return (
    <div role="group" aria-label={t('Mode')}>
      {CHOICES.map((choice, index) => (
        <GameButton
          key={choice.mode}
          art={choice.art}
          label={t(MODE_LABELS[choice.mode])}
          aria-pressed={choice.mode === current}
          disabled={isMission && choice.mode !== current}
          style={place(left + index * STEP, top)}
          onClick={() => {
            if (!isMission) onSelect(choice.mode);
          }}
        />
      ))}
    </div>
  );
};

export default ModePicker;
