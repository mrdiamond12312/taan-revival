import { countSetPieces, JEWELRY, PART, getTerms, SET_ABILITIES, type TGoods } from '@taan/game';
import { Tooltip } from 'antd';

import { getUiUrl } from '@/constants/ui-art';
import { describeAbility } from '@/helpers/describe-ability';
import { describeDays, describeTimeLeft } from '@/helpers/describe-days';
import { getSwatch } from '@/helpers/get-swatch';
import { t } from '@/helpers/translate';
import { useDyes, useEquipment } from '@/services/art/services';

const KINDS: Partial<Record<number, string>> = {
  [PART.head]: t('Skin'),
  [PART.hair]: t('Hair'),
  [PART.hat]: t('Hat'),
  [PART.eye]: t('Eyes'),
  [PART.glasses]: t('Glasses'),
  [PART.mouth]: t('Mouth'),
  [PART.ear]: t('Ears'),
  [PART.face]: t('Face'),
  [PART.clothes]: t('Clothes'),
  [PART.back]: t('Back'),
  [PART.costume]: t('Costume'),
  [JEWELRY.necklace]: t('Necklaces'),
  [JEWELRY.bracelet]: t('Bracelets'),
  [JEWELRY.ring]: t('Ring'),
};
const GRADES = {
  1: { name: t('Plain avatar'), set: t('Plain set'), color: 'text-[#9fd8ff]' },
  2: { name: t('Premium avatar'), set: t('Premium set'), color: 'text-[#ffc845]' },
};
const LIT = 'text-[#8fe36b]';
// The colors of the original's cards.
const CARD = '#2e2b2aee';
const FACT = 'text-[#ffa82e]';
const ABILITY_LINE = 'text-[#e07bea]';
const UNLIT = 'opacity-55';

/** `type` and `sex` are left out for what nobody wears. */
export type TTipItem = TGoods & { type?: number; sex?: number; dyes?: readonly number[] };

type TSetBonusProps = { grade: 1 | 2; worn: readonly number[] };

/** What clothes of this grade give together, and how much of it these ones do. */
export const SetBonus: React.FC<TSetBonusProps> = ({ grade, worn }) => {
  const equipment = useEquipment();
  const count = countSetPieces(
    worn.map((id) => equipment?.grades[id] ?? 0),
    grade,
  );
  return (
    <div className="mt-1.5 border-t border-white/25 pt-1.5">
      <b className={GRADES[grade].color}>
        {GRADES[grade].set} ({t('{count} worn', { count })})
      </b>
      {SET_ABILITIES[grade].map((ability) => (
        <div key={ability.type} className={`flex gap-2 ${count >= ability.pieces ? LIT : UNLIT}`}>
          <span className="w-12 shrink-0">{t('{count} pieces', { count: ability.pieces })}</span>
          {describeAbility(equipment?.texts, ability)}
        </div>
      ))}
    </div>
  );
};

type TFactProps = { art: string; label: string; className?: string; children: React.ReactNode };

/** One of the underlined lines at the top. */
const Fact: React.FC<TFactProps> = ({ art, label, className = '', children }) => (
  <div className="flex items-end gap-1">
    <img src={getUiUrl(art)} alt={label} className="h-4 w-9 object-contain object-left" />
    <span className={`min-w-28 border-b border-white/40 px-1 ${className}`}>{children}</span>
  </div>
);

type TItemInfoProps = {
  item: TTipItem;
  lines: readonly string[];
  worn: readonly number[];
  expiresAt: string | null | undefined;
};

const ItemInfo: React.FC<TItemInfoProps> = ({ item, lines, worn, expiresAt }) => {
  const terms = getTerms(item);
  const timeLeft = describeTimeLeft(expiresAt);
  const grades = useEquipment()?.grades;
  const allDyes = useDyes();
  const { id, name, level, type = 0, sex, about, dyes = [] } = item;
  const kind = KINDS[type];
  // Bingo cards have numbers of their own, which may be those of clothes.
  const found = kind ? grades?.[id] : undefined;
  const grade = found === 1 || found === 2 ? found : undefined;
  const isJewelry = Object.values<number>(JEWELRY).includes(type);
  const facts = [sex === 1 && t('For men'), sex === 2 && t('For women')].filter(Boolean);
  return (
    <div className="text-xs leading-[18px]">
      <Fact art="text-name" label={t('Name')}>
        {name}
      </Fact>
      {(grade ?? isJewelry) && (
        <Fact art="text-type" label={t('Type')} className={FACT}>
          {grade ? GRADES[grade].name : t('Decoration')}
        </Fact>
      )}
      {kind && (
        <Fact art="text-part" label={t('Part')} className={FACT}>
          {kind}
        </Fact>
      )}
      {facts.length > 0 && <div className="opacity-80">{facts.join(' · ')}</div>}
      {dyes.map((dyeId, index) => {
        const dye = allDyes?.find((o) => o.id === dyeId);
        return (
          dye && (
            <div key={index} className="flex items-center gap-1.5">
              {t('Color {number}', { number: index + 1 })}
              <span
                className="size-3 border border-white/60"
                style={{ background: getSwatch(dye) }}
              />
              {dye.name}
            </div>
          )
        );
      })}
      {about && <div className="mt-1 text-sm">{about}</div>}
      {timeLeft && <div className="text-yellow-300">{timeLeft}</div>}
      {level > 1 && <div>{t('Level {level}', { level })}</div>}
      {lines.map((line, index) => (
        <div key={index} className={`pl-3 ${ABILITY_LINE}`}>
          {line}
        </div>
      ))}
      {grade && <SetBonus grade={grade} worn={worn} />}
      {terms.length > 0 && (
        <div className="mt-1.5 border-t border-white/25 pt-1.5">
          {terms.map(({ days, price, isSilver, rubies }) => (
            <div key={days ?? 0}>
              {/* Only something that can be had for a while says for how long. */}
              {terms.length > 1 && `${describeDays(days)}: `}
              {price.toLocaleString('en-US')} {t(isSilver ? 'Silver' : 'Gold')}
              {rubies && ` (${t('+{count} rubies', { count: rubies })})`}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

type TItemTipProps = {
  /** Without it there is nothing to tell. */
  item: TTipItem | undefined;
  /** What it does by itself. */
  lines?: readonly string[];
  /** The colors someone chose for it. */
  dyes?: readonly number[] | undefined;
  /** When someone's own runs out. */
  expiresAt?: string | null | undefined;
  /** Clothes by id, for how much of a set is there. */
  worn?: readonly number[];
  /** Not a button that can be disabled: those do not notice the mouse. */
  children: React.ReactElement;
};

/** Tells everything about an item while the mouse is on it. */
const ItemTip: React.FC<TItemTipProps> = ({
  item,
  lines = [],
  dyes,
  expiresAt,
  worn = [],
  children,
}) => (
  <Tooltip
    placement="right"
    color={CARD}
    // An open window is above everything outside of it.
    getPopupContainer={(node) => node.closest('dialog') ?? document.body}
    styles={{ root: { maxWidth: 300, pointerEvents: 'none' } }}
    title={
      item && (
        <ItemInfo
          item={{ ...item, ...(dyes && { dyes }) }}
          lines={lines}
          worn={worn}
          expiresAt={expiresAt}
        />
      )
    }
  >
    {children}
  </Tooltip>
);

export default ItemTip;
