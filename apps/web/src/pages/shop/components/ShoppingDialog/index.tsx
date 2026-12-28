import { getTerms, MAX_GEMS_BOUGHT } from '@taan/game';
import { useState } from 'react';

import Digits from '@/components/Digits';
import GameButton from '@/components/GameButton';
import GameDialog from '@/components/GameDialog';
import ItemIcon from '@/components/ItemIcon';
import Price from '@/components/Price';
import { getUiUrl } from '@/constants/ui-art';
import { describeDays } from '@/helpers/describe-days';
import { place } from '@/helpers/place';
import { t } from '@/helpers/translate';
import type { TShopping } from '@/pages/shop/hooks/useShopPage';

type TShoppingDialogProps = {
  /** For the player, or for someone else. */
  isGift: boolean;
  lines: TShopping[];
  total: { gold: number; silver: number };
  isPaying: boolean;
  problem: string | null | undefined;
  onCount: (key: string, count: number) => void;
  onDays: (key: string, days: number | undefined) => void;
  onRemove: (key: string) => void;
  onConfirm: (isWorn: boolean) => void;
  onClose: () => void;
};

const STEP = 57;
const DARK = 'pr-1.5 text-right text-xs leading-[22px] text-white';

/** Everything the player would buy. The words are in the picture. */
const ShoppingDialog: React.FC<TShoppingDialogProps> = ({
  isGift,
  lines,
  total,
  isPaying,
  problem,
  onCount,
  onDays,
  onRemove,
  onConfirm,
  onClose,
}) => {
  const [isWorn, setIsWorn] = useState(true);
  const getProblem = (line: TShopping) => (isGift ? line.giftProblem : line.problem);
  return (
    <GameDialog
      art={isGift ? 'dialog-giving' : 'dialog-shopping'}
      label={t(isGift ? 'Give' : 'Buy')}
      width={530}
      height={664}
      onClose={onClose}
    >
      <ul className="game-scroll" style={place(62, 64, 389, 342)}>
        {lines.map((line) => {
          const { key, offer, term, dyes, count } = line;
          const terms = getTerms(offer);
          return (
            <li key={key} className="relative" style={{ height: STEP }}>
              <div
                style={{
                  ...place(0, 0, 370, 55),
                  backgroundImage: `url(${getUiUrl('shopping-row')})`,
                }}
              >
                <span style={place(5, 5, 43, 43)}>
                  {offer.kind === 'card' ? (
                    <img src={offer.picture} alt="" className="size-full object-contain" />
                  ) : (
                    <ItemIcon itemId={offer.id} dyes={dyes} />
                  )}
                </span>
                <strong className="truncate" style={place(56, 9, 150)}>
                  {offer.name}
                </strong>
                <span className="truncate text-xs text-red-800" style={place(56, 29, 150)}>
                  {getProblem(line)}
                </span>
                <span style={place(215, 3, 128)}>
                  <Price price={term.price * count} isSilver={term.isSilver} />
                </span>
                <span
                  className={DARK}
                  style={{
                    ...place(215, 25, 150, 23),
                    backgroundImage: `url(${getUiUrl('shopping-price')})`,
                  }}
                >
                  {offer.kind === 'gem' ? (
                    <label className="flex justify-end gap-1.5">
                      {t('How many')}
                      <input
                        type="number"
                        min={1}
                        max={MAX_GEMS_BOUGHT}
                        value={count || ''}
                        className="w-14 bg-transparent text-right"
                        onChange={({ target }) => {
                          onCount(key, target.valueAsNumber || 0);
                        }}
                      />
                    </label>
                  ) : terms.length > 1 ? (
                    <select
                      aria-label={t('For how long')}
                      value={term.days ?? ''}
                      className="w-full cursor-pointer bg-transparent *:text-black"
                      onChange={({ target }) => {
                        onDays(key, Number(target.value) || undefined);
                      }}
                    >
                      {terms.map(({ days, price, isSilver }) => (
                        <option key={days ?? 0} value={days ?? ''}>
                          {describeDays(days)}: {price.toLocaleString('en-US')}{' '}
                          {t(isSilver ? 'Silver' : 'Gold')}
                        </option>
                      ))}
                    </select>
                  ) : (
                    t('Forever')
                  )}
                </span>
                <GameButton
                  art="shopping-out"
                  label={t('Do not buy {name}', { name: offer.name })}
                  disabled={isPaying}
                  style={place(350, 3)}
                  onClick={() => {
                    onRemove(key);
                  }}
                />
              </div>
            </li>
          );
        })}
      </ul>
      <span className="text-right" style={place(134, 437, 132)}>
        <Digits art="money" value={total.gold.toLocaleString('en-US')} />
      </span>
      <span className="text-right" style={place(134, 458, 132)}>
        <Digits art="money" value={total.silver.toLocaleString('en-US')} />
      </span>
      <span className="text-right" style={place(134, 500, 112)}>
        <Digits art="money" value={lines.reduce((sum, { count }) => sum + count, 0)} />
      </span>
      {!isGift && (
        <button
          type="button"
          role="checkbox"
          aria-checked={isWorn}
          aria-label={t('Put it on at once')}
          className="cursor-pointer"
          style={{
            ...place(441, 533, 27, 26),
            backgroundImage: `url(${getUiUrl('button-buy-and-wear')})`,
            // The third row is the ticked one.
            backgroundPositionY: isWorn ? -52 : 0,
          }}
          onClick={() => {
            setIsWorn(!isWorn);
          }}
        />
      )}
      <p role="alert" className="font-bold text-red-700" style={place(74, 572, 230)}>
        {problem}
      </p>
      <GameButton
        art="yes"
        label={t(isGift ? 'Give' : 'Buy')}
        disabled={isPaying || lines.length === 0 || Boolean(problem) || lines.some(getProblem)}
        style={place(320, 571)}
        onClick={() => {
          onConfirm(isWorn);
        }}
      />
      <GameButton art="no" label={t('Cancel')} style={place(380, 571)} onClick={onClose} />
    </GameDialog>
  );
};

export default ShoppingDialog;
