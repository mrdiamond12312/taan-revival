import Digits from '@/components/Digits';
import GameButton from '@/components/GameButton';
import GameMenu from '@/components/GameMenu';
import GameScreen from '@/components/GameScreen';
import Pager from '@/components/Pager';
import WornItems from '@/components/WornItems';
import { BUTTONS, getUiUrl } from '@/constants/ui-art';
import { place } from '@/helpers/place';
import { t } from '@/helpers/translate';
import CardPanel from '@/pages/shop/components/CardPanel';
import ColorPanel from '@/pages/shop/components/ColorPanel';
import ExchangeDialog from '@/pages/shop/components/ExchangeDialog';
import LetterDialog from '@/pages/shop/components/LetterDialog';
import ShopItem from '@/pages/shop/components/ShopItem';
import ShoppingDialog from '@/pages/shop/components/ShoppingDialog';
import { TABS } from '@/pages/shop/helpers/get-offers';
import { useShopPage } from '@/pages/shop/hooks/useShopPage';

/** Where the original has its two panels, read from pictures of it. */
const ITEMS = { left: 38, top: 62, width: 545, height: 627 };
const CHARACTER = { left: 588, top: 46, width: 397, height: 641 };
const CARD = { left: 17, top: 43, stepX: 257, stepY: 109 };
const SEXES = [
  { sex: 1, art: 'shop-man', label: t('For men'), left: 11 },
  { sex: 2, art: 'shop-woman', label: t('For women'), left: 76 },
] as const;
const ACTIONS = [
  { art: 'buy', label: t('Buy'), window: 'buy' },
  { art: 'give', label: t('Give'), window: 'give' },
  { art: 'ask', label: t('Ask for it'), window: 'ask' },
  { art: 'get-silver', label: t('Gold for silver'), window: 'silver' },
] as const;
/** Where the last of the smaller tabs ends. */
const SUB_TABS_RIGHT = 514;
const [SUB_TAB_WIDTH] = BUTTONS['shop-all'];

const Shop: React.FC = () => {
  const shop = useShopPage();
  const { profile, selected, tab } = shop;
  return (
    <GameScreen art="bg-shop">
      <h1 className="sr-only">{t('Shop')}</h1>
      <img src={getUiUrl(`shop-title-${tab.title}`)} alt="" style={place(ITEMS.left, 30)} />
      <div role="group" aria-label={t('Categories')}>
        {TABS.map((other, index) => (
          <GameButton
            key={other.art}
            art={other.art}
            label={other.label}
            aria-pressed={other.art === tab.art}
            data-sound="select"
            style={place(ITEMS.left + 126 + index * 68, ITEMS.top - 34)}
            onClick={() => {
              shop.chooseTab(other);
            }}
          />
        ))}
      </div>
      <section
        aria-label={tab.label}
        style={{
          ...place(ITEMS.left, ITEMS.top, ITEMS.width, ITEMS.height),
          backgroundImage: `url(${getUiUrl('shop-items')})`,
        }}
      >
        {SEXES.map(({ sex, art, label, left }) => (
          <GameButton
            key={art}
            art={art}
            label={label}
            aria-pressed={sex === shop.sex}
            style={place(left, 6)}
            onClick={() => {
              shop.chooseSex(sex);
            }}
          />
        ))}
        {tab.subTabs.map(({ art, label }, index) => (
          <GameButton
            key={art}
            art={art}
            label={label}
            aria-pressed={index === shop.subTabIndex}
            data-sound="select"
            style={place(SUB_TABS_RIGHT - (tab.subTabs.length - index) * SUB_TAB_WIDTH, 8)}
            onClick={() => {
              shop.chooseSubTab(index);
            }}
          />
        ))}
        {shop.notice && (
          <p role="status" className="font-bold text-white" style={place(24, 60, 500)}>
            {shop.notice}
          </p>
        )}
        <ul>
          {shop.items.map((item, index) => (
            <li
              key={item.key}
              style={place(
                CARD.left + (index % 2) * CARD.stepX,
                CARD.top + Math.floor(index / 2) * CARD.stepY,
              )}
            >
              <ShopItem
                item={item}
                worn={shop.outfit}
                isOwned={item.kind === 'outfit' && shop.owned.includes(item.id)}
                isSelected={shop.lines.some(({ key }) => key === item.key)}
                onSelect={() => {
                  shop.choose(item);
                }}
              />
            </li>
          ))}
        </ul>
        <Pager
          page={shop.page}
          count={shop.pageCount}
          onChange={shop.setPage}
          style={place(201, 599, 148)}
        />
      </section>

      <section
        aria-label={t('Your character')}
        style={{
          ...place(CHARACTER.left, CHARACTER.top, CHARACTER.width, CHARACTER.height),
          backgroundImage: `url(${getUiUrl('shop-character')})`,
        }}
      >
        {profile && (
          <>
            <WornItems
              playerId={String(profile.id)}
              name={profile.name ?? ''}
              outfit={shop.outfit}
              dyes={shop.wornDyes}
              sex={profile.sex}
              jewelry={shop.jewelry}
              tried={shop.tried}
              onSelectTried={shop.selectOutfit}
              x={16}
              y={72}
            />
            <span style={place(90, 513)}>
              <Digits art="money" value={profile.gold.toLocaleString('en-US')} />
            </span>
            <span style={place(90, 534)}>
              <span className="sr-only">{t('Silver')}</span>
              <Digits art="money" value={profile.silver.toLocaleString('en-US')} />
            </span>
          </>
        )}
        {selected && (
          <>
            <span className="overflow-hidden" style={place(17, 330, 108, 100)}>
              <img src={selected.picture} alt="" className="max-w-none" style={place(8, 2)} />
            </span>
            {shop.dyeing ? (
              <ColorPanel key={selected.key} {...shop.dyeing} onChange={shop.chooseDyes} />
            ) : (
              <strong className="line-clamp-3 text-center text-xs" style={place(18, 432, 106)}>
                {selected.name}
              </strong>
            )}
          </>
        )}
        <p
          role="status"
          className="truncate text-xs font-bold text-red-900"
          style={place(208, 513, 166)}
        >
          {shop.problem}
        </p>
        <GameButton
          art="shop-reset"
          label={t('Back to what you wear')}
          data-sound="draw"
          disabled={shop.lines.length === 0}
          style={place(292, 268)}
          onClick={shop.clear}
        />
        {selected && shop.selectedCard && (
          <CardPanel
            card={shop.selectedCard}
            onClose={() => {
              shop.remove(selected.key);
            }}
          />
        )}
        {ACTIONS.map(({ art, label, window }, index) => (
          <GameButton
            key={art}
            art={art}
            label={label}
            disabled={window !== 'silver' && shop.lines.length === 0}
            style={place(140 + index * 57, 556)}
            onClick={() => {
              shop.open(window);
            }}
          />
        ))}
      </section>

      <GameMenu
        isInShop
        exitArt="menu-back"
        exitLabel={t('Leave the shop')}
        isExiting={false}
        onExit={shop.leave}
      />
      {(shop.openWindow === 'buy' || shop.openWindow === 'give') && (
        <ShoppingDialog
          isGift={shop.openWindow === 'give'}
          lines={shop.lines}
          total={shop.total}
          isPaying={shop.isBusy}
          problem={shop.windowProblem}
          onCount={shop.setCount}
          onDays={shop.setDays}
          onRemove={shop.remove}
          onConfirm={(isWorn) => {
            if (shop.openWindow === 'give') shop.open('give-letter');
            else shop.purchase(isWorn);
          }}
          onClose={shop.close}
        />
      )}
      {(shop.openWindow === 'give-letter' || shop.openWindow === 'ask') && (
        <LetterDialog
          label={t(shop.openWindow === 'ask' ? 'Ask for it' : 'Give')}
          initialText={
            shop.openWindow === 'ask'
              ? t('Could you buy me {items}?', {
                  items: shop.lines.map(({ offer }) => offer.name).join(', '),
                })
              : ''
          }
          isSending={shop.isBusy}
          problem={shop.windowProblem}
          onSend={shop.openWindow === 'ask' ? shop.sendRequest : shop.sendGift}
          onClose={shop.close}
        />
      )}
      {shop.openWindow === 'silver' && profile && (
        <ExchangeDialog gold={profile.gold} onClose={shop.close} />
      )}
    </GameScreen>
  );
};

export default Shop;
