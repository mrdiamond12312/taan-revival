import { getDyeChoices, type TOutfit } from '@taan/game';
import { useState } from 'react';

import GameButton from '@/components/GameButton';
import { getUiUrl } from '@/constants/ui-art';
import { getSwatch } from '@/helpers/get-swatch';
import { place } from '@/helpers/place';
import { t } from '@/helpers/translate';
import { sortDyes } from '@/pages/shop/helpers/sort-dyes';
import { useDyes } from '@/services/art/services';

type TColorPanelProps = {
  item: TOutfit;
  /** The ones it has now, one for each of its colors. */
  dyes: readonly number[];
  onChange: (dyes: number[]) => void;
};

/** An item has up to three. */
const SLOTS = ['shop-color-1', 'shop-color-2', 'shop-color-3'] as const;
/** Written, as this client has a picture in Korean for the last one. */
const TABS = [t('Normal colors'), t('Light colors'), t('Deep colors')];
const COLUMNS = 14;
const CELL = 17;

/** Where the original chooses the colors of what is selected, read from a picture of it. */
const ColorPanel: React.FC<TColorPanelProps> = ({ item, dyes, onChange }) => {
  const all = useDyes() ?? [];
  const [index, setIndex] = useState(0);
  const [chosenTab, setTab] = useState<number>();
  const choices = sortDyes(getDyeChoices(item, index, all));
  const tab = chosenTab ?? choices.find(({ id }) => id === dyes[index])?.tab ?? 1;
  return (
    <>
      <div role="group" aria-label={t('Which color')}>
        {SLOTS.slice(0, dyes.length).map((art, slot) => {
          const dye = all.find(({ id }) => id === dyes[slot]);
          return (
            <div key={art}>
              <GameButton
                art={art}
                label={t('Color {number}', { number: slot + 1 })}
                aria-pressed={slot === index}
                data-sound="select"
                style={place(18, 435 + slot * 19)}
                onClick={() => {
                  setIndex(slot);
                  setTab(undefined);
                }}
              />
              {dye && (
                <span
                  className="pointer-events-none"
                  style={{ ...place(108, 436 + slot * 19, 16, 16), background: getSwatch(dye) }}
                >
                  <img src={getUiUrl('shop-color-cover')} alt="" />
                </span>
              )}
            </div>
          );
        })}
      </div>
      <div role="group" aria-label={t('Shades')} className="flex gap-2" style={place(147, 326)}>
        {TABS.map((label, position) => {
          const number = position + 1;
          return (
            choices.some((dye) => dye.tab === number) && (
              <button
                key={label}
                type="button"
                aria-pressed={number === tab}
                data-sound="select"
                className="h-[21px] w-[64px] cursor-pointer rounded-t bg-[#8f7460] text-[11px] font-bold text-[#d8c9b4] hover:brightness-110 aria-pressed:bg-[#a98d58] aria-pressed:text-white"
                onClick={() => {
                  setTab(number);
                }}
              >
                {label}
              </button>
            )
          );
        })}
      </div>
      <div
        role="group"
        aria-label={t('Colors')}
        style={{
          ...place(138, 352, 237, 135),
          backgroundImage: `url(${getUiUrl('shop-colors')})`,
        }}
      >
        {choices
          .filter((dye) => dye.tab === tab)
          .map((dye, position) => {
            const isChosen = dye.id === dyes[index];
            return (
              <button
                key={dye.id}
                type="button"
                aria-label={dye.name}
                title={dye.name}
                aria-pressed={isChosen}
                className="cursor-pointer hover:brightness-125"
                style={{
                  ...place(
                    (position % COLUMNS) * CELL,
                    Math.floor(position / COLUMNS) * CELL,
                    16,
                    16,
                  ),
                  background: getSwatch(dye),
                }}
                onClick={() => {
                  onChange(dyes.with(index, dye.id));
                }}
              >
                <img
                  src={getUiUrl(isChosen ? 'shop-color-chosen' : 'shop-color-cover')}
                  alt=""
                  className="max-w-none"
                />
              </button>
            );
          })}
      </div>
    </>
  );
};

export default ColorPanel;
