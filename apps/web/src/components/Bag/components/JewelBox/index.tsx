import type { TBagItem } from '@/components/Bag/hooks/useBag';
import GameButton from '@/components/GameButton';
import GameDialog from '@/components/GameDialog';
import ItemIcon from '@/components/ItemIcon';
import ItemTip from '@/components/ItemTip';
import { getUiUrl } from '@/constants/ui-art';
import { place } from '@/helpers/place';
import { t } from '@/helpers/translate';

type TJewelBoxProps = { items: readonly TBagItem[]; isChanging: boolean; onClose: () => void };

/** Jewelry, which a click puts on or takes off, and gems for bingo. */
const JewelBox: React.FC<TJewelBoxProps> = ({ items, isChanging, onClose }) => (
  <GameDialog art="dialog-jewelry" label={t('Jewelry')} width={384} height={600} onClose={onClose}>
    <ul aria-label={t('Jewelry')} className="game-scroll" style={place(50, 66, 274, 432)}>
      {items.map(({ key, itemId, name, item, lines, label, isWorn, expiresAt, count, toggle }) => (
        <ItemTip key={key} item={item} lines={lines} expiresAt={expiresAt}>
          <li className="h-[54px]">
            <button
              type="button"
              aria-label={label}
              aria-pressed={isWorn}
              disabled={!toggle || isChanging}
              className="relative block size-full text-left disabled:pointer-events-none enabled:cursor-pointer enabled:hover:bg-white/25"
              onClick={toggle}
            >
              <span style={place(21, 4, 46, 46)}>
                <ItemIcon itemId={itemId} />
                {isWorn && (
                  <img
                    src={getUiUrl('bag-worn')}
                    alt=""
                    className="max-w-none"
                    style={place(-3, -3)}
                  />
                )}
              </span>
              <span className="font-readable text-[11px] leading-3" style={place(74, 3, 180)}>
                <b className="block truncate text-[13px] leading-4">
                  {name} {count && `x${count}`}
                </b>
                {/* The rest is on the card that shows on hover. */}
                <span className="line-clamp-2 whitespace-pre-line">{lines.join('\n')}</span>
              </span>
            </button>
          </li>
        </ItemTip>
      ))}
      {items.length === 0 && (
        <li className="p-4 text-center font-bold">{t('No jewelry yet. The shop has some.')}</li>
      )}
    </ul>
    <GameButton art="ok" label={t('OK')} style={place(250, 518)} onClick={onClose} />
  </GameDialog>
);

export default JewelBox;
