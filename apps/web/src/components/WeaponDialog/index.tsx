import { getWeaponName, WEAPON_CHOICES } from '@taan/game';
import { useState } from 'react';

import GameButton from '@/components/GameButton';
import GameDialog from '@/components/GameDialog';
import WeaponIcon from '@/components/WeaponIcon';
import { getUiUrl } from '@/constants/ui-art';
import { WEAPON_TEXTS } from '@/constants/weapon-texts';
import { place } from '@/helpers/place';
import { t } from '@/helpers/translate';
import { getWeaponNameUrl } from '@/services/art/api-services';
import { useWeaponTexts } from '@/services/art/services';

type TWeaponDialogProps = {
  weaponId: string;
  onSelect: (weaponId: string) => void;
  onClose: () => void;
};

/** One more than the picture of the window has, so they are smaller and cover its own. */
const COLUMNS = 8;
const SLOT_SCALE = 0.89;
const TOOLTIP_WIDTH = 330;

const placeSlot = (index: number) => ({
  left: 235 + (index % COLUMNS) * 82,
  top: 60 + Math.floor(index / COLUMNS) * 107,
});

const WeaponDialog: React.FC<TWeaponDialogProps> = ({ weaponId, onSelect, onClose }) => {
  /** The one the mouse or the focus is on. */
  const [lookedAtId, setLookedAtId] = useState<string>();
  const shownId = lookedAtId ?? weaponId;
  const text = useWeaponTexts()?.[shownId];
  const lookedAt = placeSlot(WEAPON_CHOICES.indexOf(shownId));
  const stopLooking = () => {
    setLookedAtId(undefined);
  };
  return (
    <GameDialog
      art="dialog-weapon"
      label={t('Choose a weapon')}
      width={940}
      height={352}
      onClose={onClose}
    >
      <img src={getWeaponNameUrl(shownId)} alt={getWeaponName(shownId)} style={place(47, 61)} />
      {/* Its shape is the original's rating of the weapon. */}
      <span
        className="opacity-70"
        style={{
          ...place(91, 129, 128, 128),
          backgroundImage: `url(${getUiUrl(`gauge-${shownId}`)})`,
        }}
      />
      <span className="bg-[#3a2212]" style={place(231, 56, 659, 216)} />
      {WEAPON_CHOICES.map((id, index) => {
        const isSelected = id === weaponId;
        const { left, top } = placeSlot(index);
        return (
          <button
            key={id}
            type="button"
            aria-label={getWeaponName(id)}
            aria-pressed={isSelected}
            data-sound="select"
            className="cursor-pointer hover:brightness-110"
            style={{
              ...place(left, top, 87, 101),
              transform: `scale(${SLOT_SCALE})`,
              transformOrigin: 'top left',
              backgroundImage: `url(${getUiUrl(isSelected ? 'weapon-slot-selected' : 'weapon-slot')})`,
            }}
            onClick={() => {
              onSelect(id);
            }}
            onDoubleClick={onClose}
            onPointerEnter={() => {
              setLookedAtId(id);
            }}
            onPointerLeave={stopLooking}
            onFocus={() => {
              setLookedAtId(id);
            }}
            onBlur={stopLooking}
          >
            <WeaponIcon weaponId={id} style={place(-20, -12)} />
            <img src={getWeaponNameUrl(id, 'name-small')} alt="" style={place(2, 85)} />
          </button>
        );
      })}
      {lookedAtId && (
        <p
          role="tooltip"
          lang={text && 'vi'}
          className="pointer-events-none z-10 rounded border border-[#7a5230] bg-[#fff8e1]/95 px-2 py-1 text-[14px] leading-[18px] font-bold whitespace-pre-line text-[#3b2412] shadow-lg"
          style={place(
            Math.min(lookedAt.left, 900 - TOOLTIP_WIDTH),
            lookedAt.top + 104,
            TOOLTIP_WIDTH,
          )}
        >
          {text ? `${text.description}\n${text.tip}` : WEAPON_TEXTS[shownId]}
        </p>
      )}
      <GameButton art="ok" label={t('OK')} style={place(815, 283)} onClick={onClose} />
    </GameDialog>
  );
};

export default WeaponDialog;
