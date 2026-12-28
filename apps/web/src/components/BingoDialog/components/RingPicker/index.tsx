import GameButton from '@/components/GameButton';
import GameDialog from '@/components/GameDialog';
import ItemIcon from '@/components/ItemIcon';
import ItemTip from '@/components/ItemTip';
import { describeJewelry } from '@/helpers/describe-ability';
import { place } from '@/helpers/place';
import { t } from '@/helpers/translate';
import { useGoods } from '@/hooks/useGoods';
import { useEquipment } from '@/services/art/services';
import type { TOwnedJewelry } from '@/services/wardrobe/api-services';

const GRID = { left: 41, top: 51, columns: 10, step: 46 };

type TRingPickerProps = { rings: TOwnedJewelry[]; onChoose: (jewelryId?: number) => void };

/** Which ring goes into a card, as each has abilities of its own. The picture says how. */
const RingPicker: React.FC<TRingPickerProps> = ({ rings, onChoose }) => {
  const getGoods = useGoods();
  const equipment = useEquipment();
  const close = () => {
    onChoose();
  };
  return (
    <GameDialog
      art="dialog-bingo-ring"
      label={t('Choose a ring')}
      width={565}
      height={240}
      onClose={close}
    >
      <ul>
        {/* shortcut: as many as the picture has places, page them when someone keeps more */}
        {rings.slice(0, 20).map(({ id, itemId, abilities }, index) => {
          const { name, item } = getGoods(itemId);
          const lines = describeJewelry(equipment, itemId, abilities);
          const label = [name, ...lines].join('\n');
          return (
            <ItemTip key={id} item={item} lines={lines}>
              <li
                style={place(
                  GRID.left + (index % GRID.columns) * GRID.step,
                  GRID.top + Math.floor(index / GRID.columns) * GRID.step,
                  45,
                  45,
                )}
              >
                <button
                  type="button"
                  aria-label={label}
                  className="size-full cursor-pointer hover:brightness-110 focus:ring-2 focus:ring-amber-500"
                  onDoubleClick={() => {
                    onChoose(id);
                  }}
                  onKeyDown={({ key }) => {
                    if (key === 'Enter') onChoose(id);
                  }}
                >
                  <ItemIcon itemId={itemId} />
                </button>
              </li>
            </ItemTip>
          );
        })}
      </ul>
      {rings.length === 0 && (
        <p role="status" className="font-bold" style={place(41, 145, 450)}>
          {t('You have no such ring, or you are wearing it')}
        </p>
      )}
      <GameButton art="no" label={t('Cancel')} style={place(450, 175)} onClick={close} />
    </GameDialog>
  );
};

export default RingPicker;
