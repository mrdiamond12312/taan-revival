import { JEWELRY, PART, type TDyes, type TSex } from '@taan/game';
import { type ComponentProps, useEffect, useState } from 'react';

import GameButton from '@/components/GameButton';
import ItemIcon from '@/components/ItemIcon';
import ItemTip from '@/components/ItemTip';
import LevelBadge from '@/components/LevelBadge';
import Portrait from '@/components/Portrait';
import { getUiUrl } from '@/constants/ui-art';
import { describeJewelry } from '@/helpers/describe-ability';
import { place } from '@/helpers/place';
import { t } from '@/helpers/translate';
import { useEquipment, useOutfits } from '@/services/art/services';
import type { TOwnedJewelry, TWardrobe } from '@/services/wardrobe/api-services';

/** The places in the original's pictures, from the first one. */
const SLOTS: { type: number; left: number; top: number }[] = [
  { type: PART.hair, left: 0, top: 0 },
  { type: PART.eye, left: 0, top: 49 },
  { type: PART.mouth, left: 0, top: 98 },
  { type: PART.ear, left: 0, top: 147 },
  { type: PART.head, left: 0, top: 196 },
  { type: PART.back, left: 49, top: 0 },
  { type: JEWELRY.necklace, left: 271, top: 0 },
  { type: JEWELRY.bracelet, left: 271, top: 49 },
  { type: JEWELRY.ring, left: 271, top: 98 },
  { type: PART.hat, left: 320, top: 0 },
  { type: PART.glasses, left: 320, top: 49 },
  { type: PART.clothes, left: 320, top: 98 },
  { type: PART.face, left: 320, top: 147 },
  { type: PART.costume, left: 320, top: 196 },
];
const FEET = { x: 183, y: 212 };

type TMood = NonNullable<ComponentProps<typeof Portrait>['mood']>;
/** In the original's order and words. That "Ya ho" is the cheer after a victory is a guess. */
const EMOTIONS = [
  { art: 'emotion-love', label: t('Love'), mood: 'love' },
  { art: 'emotion-smile', label: t('Smile'), mood: 'smile' },
  { art: 'emotion-tears', label: t('Tears'), mood: 'tears' },
  { art: 'emotion-shock', label: t('Shock'), mood: 'shock' },
  { art: 'emotion-special', label: t('Yahoo'), mood: 'happy' },
] as const satisfies { mood: TMood; art: string; label: string }[];
/** Twice through a face, which takes 2 seconds. A guess. */
const EMOTION_TIME = 4000;

type TWornItemsProps = {
  playerId: string;
  name: string;
  /** With it, the badge is in front of the name. */
  level?: number;
  outfit: readonly number[];
  dyes: TDyes;
  sex: TSex | null;
  /** All of the player's: what is not worn is left out. */
  jewelry: readonly (Omit<TOwnedJewelry, 'expiresAt'> & Partial<TOwnedJewelry>)[];
  /** When clothes run out, by id. Only known of the player's own. */
  expires?: TWardrobe['expires'] | undefined;
  /** Where the first slot is. */
  x: number;
  y: number;
  /** Left out where nothing can be taken off. */
  onTakeOff?: (itemId: number) => void;
  onTakeOffJewelry?: (id: number) => void;
  /** Of the outfit, what is only tried on. */
  tried?: readonly number[];
  onSelectTried?: (itemId: number) => void;
};

/** A character with what it wears around it, for the pictures of the shop and the bag. */
const WornItems: React.FC<TWornItemsProps> = ({
  playerId,
  name,
  level,
  outfit,
  dyes,
  sex,
  jewelry,
  expires,
  x,
  y,
  onTakeOff,
  onTakeOffJewelry,
  tried = [],
  onSelectTried,
}) => {
  const equipment = useEquipment();
  const [mood, setMood] = useState<TMood>('calm');
  useEffect(() => {
    if (mood === 'calm') return undefined;
    const timer = setTimeout(() => {
      setMood('calm');
    }, EMOTION_TIME);
    return () => {
      clearTimeout(timer);
    };
  }, [mood]);
  const clothes = (useOutfits() ?? [])
    .filter(({ id }) => outfit.includes(id))
    .map((item) => ({
      ...item,
      lines: [] as string[],
      expiresAt: expires?.[item.id],
      takeOff:
        onTakeOff &&
        (() => {
          onTakeOff(item.id);
        }),
    }));
  const pieces = jewelry
    .filter(({ isWorn }) => isWorn)
    .flatMap(({ id, itemId, abilities, expiresAt }) => {
      const item = equipment?.jewelry.find((o) => o.id === itemId);
      if (!item) return [];
      return {
        ...item,
        lines: describeJewelry(equipment, itemId, abilities),
        expiresAt,
        takeOff:
          onTakeOffJewelry &&
          (() => {
            onTakeOffJewelry(id);
          }),
      };
    });
  const worn = [...clothes, ...pieces];
  return (
    <>
      {level !== undefined && <LevelBadge level={level} style={place(x - 2, y - 48)} />}
      <strong
        className={`truncate text-white ${level === undefined ? 'text-center' : ''}`}
        style={level === undefined ? place(x, y - 42, 366) : place(x + 40, y - 42, 310)}
      >
        {name}
      </strong>
      <Portrait
        playerId={playerId}
        outfit={outfit}
        dyes={dyes}
        sex={sex}
        x={x + FEET.x}
        y={y + FEET.y}
        mood={mood}
      />
      <div role="group" aria-label={t('Emotions')} className="flex" style={place(x + 115, y + 4)}>
        {EMOTIONS.map((emotion) => (
          <GameButton
            key={emotion.art}
            art={emotion.art}
            label={emotion.label}
            aria-pressed={emotion.mood === mood}
            onClick={() => {
              setMood(emotion.mood);
            }}
          />
        ))}
      </div>
      {SLOTS.map(({ type, left, top }) => {
        const item = worn.find((o) => o.type === type);
        if (!item) return null;
        const isTried = tried.includes(item.id);
        const act = isTried ? () => onSelectTried?.(item.id) : item.takeOff;
        const label = [
          item.takeOff ? t('Take off {name}', { name: item.name }) : item.name,
          ...item.lines,
        ].join('\n');
        return (
          <ItemTip
            key={type}
            item={item}
            lines={item.lines}
            worn={outfit}
            dyes={dyes[item.id]}
            expiresAt={item.expiresAt}
          >
            <span style={place(x + left, y + top, 45, 45)}>
              <button
                type="button"
                aria-label={label}
                data-sound={isTried ? undefined : 'draw'}
                disabled={!act}
                className="size-full border border-[#918873] bg-[#e4dfc9] disabled:pointer-events-none enabled:cursor-pointer enabled:hover:brightness-110"
                onClick={act}
              >
                <ItemIcon itemId={item.id} dyes={dyes[item.id]} />
              </button>
              {isTried && (
                <img
                  src={getUiUrl('shop-tried')}
                  alt=""
                  className="pointer-events-none max-w-none"
                  style={place(0, 0)}
                />
              )}
            </span>
          </ItemTip>
        );
      })}
    </>
  );
};

export default WornItems;
