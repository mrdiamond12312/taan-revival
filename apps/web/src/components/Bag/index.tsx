import { Tooltip } from 'antd';
import { useState } from 'react';

import JewelBox from '@/components/Bag/components/JewelBox';
import { useBag } from '@/components/Bag/hooks/useBag';
import Digits from '@/components/Digits';
import GameButton from '@/components/GameButton';
import GameDialog from '@/components/GameDialog';
import ItemIcon from '@/components/ItemIcon';
import ItemTip, { SetBonus } from '@/components/ItemTip';
import Pager from '@/components/Pager';
import WornItems from '@/components/WornItems';
import { getUiUrl } from '@/constants/ui-art';
import { place } from '@/helpers/place';
import { t } from '@/helpers/translate';

type TBagProps = { onClose: () => void };

const GRID = { left: 446, top: 65, columns: 10, step: 46 };

/** What the player owns. A click moves something to its place on the character, or back. */
const Bag: React.FC<TBagProps> = ({ onClose }) => {
  const bag = useBag();
  const [isJewelBoxOpen, setIsJewelBoxOpen] = useState(false);
  return (
    <GameDialog art="dialog-bag" label={t('Inventory')} width={967} height={593} onClose={onClose}>
      {/* A double click must not select the words around. */}
      <div className="absolute inset-0 touch-manipulation select-none">
        {bag.profile && (
          <>
            <WornItems
              playerId={String(bag.profile.id)}
              name={bag.profile.name ?? ''}
              level={bag.level}
              outfit={bag.worn}
              dyes={bag.dyes}
              sex={bag.profile.sex}
              x={47}
              y={108}
              jewelry={bag.jewelry}
              expires={bag.expires}
              onTakeOff={bag.takeOff}
              onTakeOffJewelry={bag.takeOffJewelry}
            />
            {/* Inside the window, which is above everything else. */}
            <Tooltip
              placement="right"
              getPopupContainer={(node) => node.closest('dialog') ?? document.body}
              styles={{ root: { maxWidth: 300, pointerEvents: 'none' } }}
              title={
                <div className="text-xs leading-[18px]">
                  <SetBonus grade={2} worn={bag.worn} />
                  <SetBonus grade={1} worn={bag.worn} />
                </div>
              }
            >
              <img src={getUiUrl('set-option')} alt={t('Set bonus')} style={place(105, 308)} />
            </Tooltip>
            <span className="text-center" style={place(126, 367, 100)}>
              {bag.level}
            </span>
            <progress
              aria-label={t('Experience')}
              value={bag.progress}
              className="h-2.5 appearance-none [&::-moz-progress-bar]:bg-amber-500 [&::-webkit-progress-bar]:bg-transparent [&::-webkit-progress-value]:bg-amber-500"
              style={place(128, 397, 271)}
            />
            <span
              className="text-center text-[11px] leading-[14px] font-bold text-white [text-shadow:0_0_2px_#000,0_0_2px_#000]"
              style={place(128, 395, 271)}
            >
              {(bag.progress * 100).toFixed(2)}%
            </span>
            <span style={place(566, 448)}>
              <Digits art="money" value={bag.profile.gold.toLocaleString('en-US')} />
            </span>
            <span style={place(566, 472)}>
              <span className="sr-only">{t('Silver')}</span>
              <Digits art="money" value={bag.profile.silver.toLocaleString('en-US')} />
            </span>
          </>
        )}

        <ul aria-label={t('Your things')}>
          {bag.items.map(({ key, itemId, item, lines, label, expiresAt, putOn }, index) => {
            const left = GRID.left + (index % GRID.columns) * GRID.step;
            const top = GRID.top + Math.floor(index / GRID.columns) * GRID.step;
            return (
              <ItemTip
                key={key}
                item={item}
                lines={lines}
                dyes={bag.dyes[itemId]}
                expiresAt={expiresAt}
                worn={bag.worn}
              >
                <li style={place(left, top, 45, 45)}>
                  <button
                    type="button"
                    aria-label={label}
                    data-sound="draw"
                    disabled={!putOn || bag.isChanging}
                    className="size-full p-px disabled:pointer-events-none enabled:cursor-pointer enabled:hover:brightness-110"
                    onClick={(event) => {
                      // The second of a double click would put on what moved into this place.
                      if (event.detail < 2) putOn?.();
                    }}
                  >
                    <ItemIcon itemId={itemId} dyes={bag.dyes[itemId]} />
                  </button>
                </li>
              </ItemTip>
            );
          })}
        </ul>
        {bag.pageCount > 1 && (
          <Pager
            page={bag.page}
            count={bag.pageCount}
            onChange={bag.setPage}
            style={{ ...place(720, 520, 100), color: 'inherit' }}
          />
        )}
        <p role="status" className="font-bold" style={place(50, 515, 650)}>
          {bag.problem ??
            (bag.isEmpty
              ? t('Nothing here yet. Buy something in the shop.')
              : t('Click something to put it on, or to take it off.'))}
        </p>
        <GameButton
          art="jewel-box"
          label={t('Jewelry')}
          style={place(444, 441)}
          onClick={() => {
            setIsJewelBoxOpen(true);
          }}
        />
        <GameButton art="ok" label={t('OK')} style={place(842, 514)} onClick={onClose} />
        {isJewelBoxOpen && (
          <JewelBox
            items={bag.jewels}
            isEmpty={bag.jewelry.length === 0}
            isChanging={bag.isChanging}
            onClose={() => {
              setIsJewelBoxOpen(false);
            }}
          />
        )}
      </div>
    </GameDialog>
  );
};

export default Bag;
