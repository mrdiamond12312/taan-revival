import { getItemName, MAX_ITEM_SLOTS, type TCharacter } from '@taan/game';

import GameButton from '@/components/GameButton';
import { getUiUrl } from '@/constants/ui-art';
import { place } from '@/helpers/place';
import { t, translateMessage } from '@/helpers/translate';
import EffectTip from '@/pages/match/components/MatchBoard/components/EffectTip';
import { describeItem } from '@/pages/match/components/MatchBoard/helpers/describe';
import { getItemUrl } from '@/services/art/api-services';

type TItemSlotsProps = {
  me: TCharacter;
  /** How many this player has; the others are only shown. */
  count: number;
  /** Nobody to use them on now. They can be thrown away all the same. */
  isDisabled: boolean;
  onUse: (slot: number) => void;
  onDrop: (slot: number) => void;
};

const SIZE = 40;
const STEP = 44;

/** What the player caught, on F1 to F3, or F4 with a necklace. A right click throws it away, as in the original. */
const ItemSlots: React.FC<TItemSlotsProps> = ({ me, count, isDisabled, onUse, onDrop }) => {
  return (
    <div role="group" aria-label={t('Items')} style={place(659, 90)}>
      {Array.from({ length: count }, (_, slot) => {
        const itemId = me.items[slot];
        const name = translateMessage(itemId ? getItemName(itemId) : 'Empty');
        const label = `${name} (F${slot + 1})`;
        const canUse = !isDisabled && Boolean(itemId);
        // As if it were used now, with what is used already.
        const lines = itemId
          ? describeItem(itemId, { ...me, usedItems: [...me.usedItems, itemId] })
          : [];
        return (
          <EffectTip key={slot} name={label} lines={lines}>
            <div
              className="group"
              style={place(slot * STEP, 0, SIZE, SIZE)}
              onContextMenu={(event) => {
                event.preventDefault();
                if (itemId) onDrop(slot);
              }}
            >
              <button
                type="button"
                aria-label={label}
                disabled={!canUse}
                className="size-full cursor-pointer disabled:pointer-events-none"
                style={{ backgroundImage: `url(${getUiUrl(`item-slot-${slot + 1}`)})` }}
                onClick={() => {
                  onUse(slot);
                }}
              >
                {itemId && (
                  <img src={getItemUrl(itemId)} alt="" draggable={false} className="size-full" />
                )}
              </button>
              {canUse && (
                <span
                  aria-hidden
                  className="hud-light item-glow"
                  style={{
                    ...place(-12, -12, 64, 64),
                    backgroundImage: `url(${getUiUrl('item-glow')})`,
                  }}
                />
              )}
              {itemId && (
                <GameButton
                  art="close"
                  label={t('Throw away {name}', { name })}
                  data-sound="draw"
                  className="opacity-0 group-hover:opacity-100 focus-visible:opacity-100 pointer-coarse:opacity-100"
                  style={place(SIZE - 12, -6)}
                  onClick={() => {
                    onDrop(slot);
                  }}
                />
              )}
            </div>
          </EffectTip>
        );
      })}
      {count < MAX_ITEM_SLOTS && (
        <img src={getUiUrl('item-slot-4')} alt="" style={place(count * STEP, 0)} />
      )}
    </div>
  );
};

export default ItemSlots;
