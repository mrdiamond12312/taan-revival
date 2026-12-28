import { MAX_BINGO_CARDS } from '@taan/game';

import BingoBoard from '@/components/BingoBoard';
import RingPicker from '@/components/BingoDialog/components/RingPicker';
import { useBingoDialog } from '@/components/BingoDialog/hooks/useBingoDialog';
import GameButton from '@/components/GameButton';
import GameDialog from '@/components/GameDialog';
import ItemIcon from '@/components/ItemIcon';
import ItemTip from '@/components/ItemTip';
import { getUiUrl } from '@/constants/ui-art';
import { place } from '@/helpers/place';
import { t } from '@/helpers/translate';
import { getBingoPictureUrl } from '@/services/art/api-services';

const CARDS = { left: 52, top: 91, step: 49, height: 392 };
const NEEDS = { left: 581, top: 85, step: 54 };
/** The rows of the picture `bingo-needs`, the last of which is for any ring. */
const NEED_ROWS = [984, 910, 911, 909, 985, 907, 906, 912];
const NEED_HEIGHT = 53;

type TBingoDialogProps = { onClose: () => void };

/** The player's bingo cards: what they take, and what they give. */
const BingoDialog: React.FC<TBingoDialogProps> = ({ onClose }) => {
  const bingo = useBingoDialog();
  const { selected, reward } = bingo;
  return (
    <GameDialog art="dialog-bingo" label={t('Bingo')} width={928} height={624} onClose={onClose}>
      <span style={place(180, 68)}>
        ({bingo.cards.length} / {MAX_BINGO_CARDS})
      </span>
      <ul
        aria-label={t('Your cards')}
        className="game-scroll"
        style={place(CARDS.left, CARDS.top, 195, CARDS.height)}
      >
        {bingo.cards.map(({ id, card }) => {
          const isSelected = id === selected?.id;
          return (
            <li key={id} style={{ height: CARDS.step }}>
              <button
                type="button"
                aria-pressed={isSelected}
                className="relative block h-[46px] w-[177px] cursor-pointer text-left text-xs hover:brightness-105"
                style={{
                  backgroundImage: `url(${getUiUrl(isSelected ? 'bingo-card-row-selected' : 'bingo-card-row')})`,
                }}
                onClick={() => {
                  bingo.select(id);
                }}
              >
                <img
                  src={getBingoPictureUrl(`card-${card.id}-small`)}
                  alt=""
                  className="max-w-none"
                  style={place(4, 5)}
                />
                <span className="line-clamp-2" title={card.name} style={place(49, 6, 124)}>
                  {card.name}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      {bingo.isDeleting ? (
        <div className="flex items-center gap-1" style={place(50, 489, 200)}>
          <strong className="text-xs text-red-800">
            {t('Delete it? Nothing on it comes back.')}
          </strong>
          <GameButton art="yes" label={t('Delete the card')} onClick={bingo.remove} />
          <GameButton art="no" label={t('Cancel')} onClick={bingo.keep} />
        </div>
      ) : (
        <GameButton
          art="bingo-delete"
          label={t('Delete the card')}
          disabled={!selected || bingo.isBusy}
          style={place(65, 492)}
          onClick={bingo.askToDelete}
        />
      )}

      {selected && (
        <>
          <strong className="truncate text-center" style={place(284, 63, 286)}>
            {selected.card.name}
          </strong>
          <span className="text-center" style={place(284, 84, 286)}>
            {t('{count} bingo lines to complete it', { count: selected.card.lines })}
          </span>
          <div style={place(281, 114)}>
            <BingoBoard
              card={selected.card}
              filled={selected.filled}
              isDisabled={bingo.isBusy}
              onFill={bingo.fillCell}
            />
          </div>
          {reward && (
            <>
              <ItemTip item={reward.item} lines={reward.lines}>
                <span style={place(288, 470, 48, 48)}>
                  <ItemIcon itemId={selected.reward.itemId} />
                </span>
              </ItemTip>
              <strong className="line-clamp-2" style={place(344, 474, 140)}>
                {reward.name}
                {reward.count > 1 && ` x${reward.count}`}
              </strong>
            </>
          )}
          <GameButton
            art="bingo-reward"
            label={t('Take the reward')}
            disabled={!bingo.isComplete || bingo.isBusy}
            style={place(490, 500)}
            onClick={bingo.claim}
          />
        </>
      )}

      <ul aria-label={t('What it takes')}>
        {bingo.needs.map(({ kind, itemId, count, cell, canUse }, index) => {
          const { name, item, lines } = bingo.getGoods(itemId);
          const row = kind === 'ring' ? NEED_ROWS.length : NEED_ROWS.indexOf(itemId);
          return (
            <ItemTip key={itemId} item={item} lines={lines}>
              <li
                style={{
                  ...place(NEEDS.left, NEEDS.top + index * NEEDS.step, 257, NEED_HEIGHT),
                  backgroundImage: `url(${getUiUrl('bingo-needs')})`,
                  backgroundPositionY: -row * NEED_HEIGHT,
                }}
              >
                {kind === 'ring' ? (
                  <>
                    <span style={place(23, 4, 44, 44)}>
                      <ItemIcon itemId={itemId} />
                    </span>
                    <span style={place(75, 26)}>{name}</span>
                  </>
                ) : (
                  <span className="sr-only">{name}</span>
                )}
                <strong className="text-right" style={place(180, 6, 70)}>
                  {t('{count} left', { count })}
                </strong>
                <GameButton
                  art="bingo-use"
                  label={t('Use {name}', { name })}
                  disabled={!canUse || bingo.isBusy}
                  style={place(177, 29)}
                  onClick={() => {
                    if (cell !== undefined) bingo.fillCell(cell);
                  }}
                />
              </li>
            </ItemTip>
          );
        })}
      </ul>

      <p role="status" className="text-base font-bold" style={place(290, 552, 500)}>
        {bingo.message ||
          (bingo.isLoaded && bingo.cards.length === 0
            ? t('No cards yet. The shop has them under Game.')
            : '')}
      </p>
      <GameButton art="ok" label={t('Close')} style={place(810, 545)} onClick={onClose} />
      {bingo.ringsToUse && <RingPicker rings={bingo.ringsToUse} onChoose={bingo.chooseRing} />}
    </GameDialog>
  );
};

export default BingoDialog;
