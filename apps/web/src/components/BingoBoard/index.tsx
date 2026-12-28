import { getFullLines, isCardComplete, isCellFull, type TBingoCard } from '@taan/game';

import ItemIcon from '@/components/ItemIcon';
import ItemTip from '@/components/ItemTip';
import { getUiUrl } from '@/constants/ui-art';
import { place } from '@/helpers/place';
import { t } from '@/helpers/translate';
import { useGoods } from '@/hooks/useGoods';
import { getBingoPictureUrl } from '@/services/art/api-services';

const WIDTH = 290;
const HEIGHT = 321;
/** Between the middles of two cells, around the middle of the card. */
const STEP = 55;

type TBingoBoardProps = {
  card: TBingoCard;
  filled: readonly number[];
  /** Left out where the card is only shown. */
  onFill?: (cell: number) => void;
  isDisabled?: boolean;
};

/** A card is a picture with holes, and what a cell takes shines through them. */
const BingoBoard: React.FC<TBingoBoardProps> = ({ card, filled, onFill, isDisabled }) => {
  const getGoods = useGoods();
  const getCenter = (index: number) => ({
    x: WIDTH / 2 + ((index % card.size) - (card.size - 1) / 2) * STEP,
    y: HEIGHT / 2 + (Math.floor(index / card.size) - (card.size - 1) / 2) * STEP,
  });
  const lines = getFullLines(card, filled);
  return (
    <div className="relative" style={{ width: WIDTH, height: HEIGHT }}>
      {card.cells.map(({ kind, itemId }, index) => {
        if (kind === 'free') return null;
        const { x, y } = getCenter(index);
        const name = kind === 'ring' ? 'ring-empty' : `gem-${itemId}-empty`;
        return (
          <img
            key={index}
            src={getBingoPictureUrl(name)}
            alt=""
            className="max-w-none"
            style={place(x - STEP / 2, y - STEP / 2)}
          />
        );
      })}
      <img src={getBingoPictureUrl(`card-${card.id}`)} alt="" style={place(0, 0, WIDTH, HEIGHT)} />
      {card.cells.map(({ kind, itemId }, index) => {
        const { x, y } = getCenter(index);
        const isFull = isCellFull(card, filled, index);
        const goods = kind === 'free' ? undefined : getGoods(itemId);
        const name = goods?.name ?? t('Free');
        const label = isFull && kind !== 'free' ? t('{name} (full)', { name }) : name;
        return (
          <ItemTip key={index} item={goods?.item} lines={goods?.lines ?? []}>
            <span style={place(x - 22, y - 22, 44, 44)}>
              <button
                type="button"
                aria-label={label}
                disabled={!onFill || isFull || isDisabled}
                className="size-full rounded-full disabled:pointer-events-none enabled:cursor-pointer enabled:hover:bg-white/40"
                onClick={() => onFill?.(index)}
              >
                {isFull &&
                  (kind === 'ring' ? (
                    <span style={place(4, 4, 36, 36)}>
                      <ItemIcon itemId={itemId} />
                    </span>
                  ) : (
                    <img
                      src={getBingoPictureUrl(kind === 'free' ? 'free' : `gem-${itemId}-full`)}
                      alt=""
                      className="max-w-none"
                      style={place(22 - STEP / 2, 22 - STEP / 2)}
                    />
                  ))}
              </button>
            </span>
          </ItemTip>
        );
      })}
      <svg
        aria-hidden
        className="pointer-events-none"
        style={place(0, 0, WIDTH, HEIGHT)}
        fill="none"
        stroke="#e6212b"
        strokeWidth={3}
      >
        {lines.map((line) => {
          const from = getCenter(line[0] ?? 0);
          const to = getCenter(line.at(-1) ?? 0);
          return (
            <line key={line.join()} x1={from.x} y1={from.y} x2={to.x} y2={to.y} opacity={0.6} />
          );
        })}
        {[...new Set(lines.flat())].map((index) => {
          const { x, y } = getCenter(index);
          return <circle key={index} cx={x} cy={y} r={22} />;
        })}
      </svg>
      {isCardComplete(card, filled) && (
        <span role="status" className="pointer-events-none" style={place(-22, -26, 128, 128)}>
          <img src={getUiUrl('bingo-burst')} alt="" style={place(0, 0)} />
          <img src={getUiUrl('text-bingo')} alt="Bingo!!" style={place(2, 42)} />
        </span>
      )}
    </div>
  );
};

export default BingoBoard;
