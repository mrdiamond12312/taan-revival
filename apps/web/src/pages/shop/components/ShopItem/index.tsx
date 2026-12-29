import { getTerms } from '@taan/game';

import ItemTip from '@/components/ItemTip';
import Price from '@/components/Price';
import { getUiUrl } from '@/constants/ui-art';
import { describeDays } from '@/helpers/describe-days';
import { place } from '@/helpers/place';
import { t } from '@/helpers/translate';
import type { TOffer } from '@/pages/shop/helpers/get-offers';

type TShopItemProps = {
  item: TOffer;
  /** Clothes by id. */
  worn: readonly number[];
  isOwned: boolean;
  /** Whether it is among what the player would buy. */
  isSelected: boolean;
  onSelect: () => void;
};

const ShopItem: React.FC<TShopItemProps> = ({ item, worn, isOwned, isSelected, onSelect }) => {
  const { name, level, badge, picture } = item;
  // As in the original: what the shortest time costs.
  const [term] = getTerms(item);
  const rubies = term?.rubies;
  const details = item.details.join('\n');
  return (
    <ItemTip item={item} lines={item.details} worn={worn}>
      <button
        type="button"
        aria-pressed={isSelected}
        data-sound="list"
        className="relative block h-[105px] w-[251px] cursor-pointer text-left hover:brightness-105"
        style={{
          backgroundImage: `url(${getUiUrl(isSelected ? 'shop-item-selected' : 'shop-item')})`,
        }}
        onClick={onSelect}
      >
        <span className="overflow-hidden" style={place(3, 4, 90, 97)}>
          {/* The picture is larger than its box, and what it shows is in its top left corner. */}
          <img src={picture} alt="" className="max-w-none" style={place(-1, 2)} />
        </span>
        {badge && (
          <img
            src={getUiUrl(`shop-${badge}`)}
            alt={t(badge === 'new' ? 'New' : 'Hot')}
            style={place(-2, -3)}
          />
        )}
        <strong className="truncate text-right" style={place(101, 4, 144)}>
          {name}
        </strong>
        <span style={place(97, 28, 148)}>
          <Price price={term?.price ?? 0} isSilver={term?.isSilver} />
        </span>
        {details && (
          <span
            // The level, the days and the rubies need the last line.
            className={`text-[11px] leading-[13px] whitespace-pre-line ${level > 1 || rubies || term?.days ? 'line-clamp-2' : 'line-clamp-4'}`}
            style={place(101, 50, 146)}
          >
            {details}
          </span>
        )}
        <span className="flex justify-between text-xs" style={place(101, 82, 144)}>
          {isOwned ? (
            <strong className="text-green-800">{t('Owned')}</strong>
          ) : (
            <span>{level > 1 && t('Level {level}', { level })}</span>
          )}
          {term?.days && <span>{describeDays(term.days)}</span>}
          {rubies && (
            <span className="text-red-800">{t('+{count} rubies', { count: rubies })}</span>
          )}
        </span>
      </button>
    </ItemTip>
  );
};

export default ShopItem;
