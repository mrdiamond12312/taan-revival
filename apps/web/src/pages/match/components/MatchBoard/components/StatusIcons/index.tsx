import { getPoisonStacks, isEnraged, type TCharacter } from '@taan/game';

import { t } from '@/helpers/translate';
import EffectTip from '@/pages/match/components/MatchBoard/components/EffectTip';
import { describeStatus, type TEffect } from '@/pages/match/components/MatchBoard/helpers/describe';
import { getItemUrl, getSceneTextureUrl } from '@/services/art/api-services';

type TPicture = { url: string; size?: string; position?: string; color?: string };

/** Of a sheet, only the first of its frames. */
const cut = (texture: string, size: string): TPicture => ({
  url: getSceneTextureUrl('effects/status', texture),
  size,
});

/* From what the original shows on the character. The fish's boost has no picture there: it adds 15 %. */
const PICTURES: Record<TEffect, TPicture> = {
  poison: cut('missile_doll_effect_object_04', '100% 100%'),
  stun: cut('missile_hammer_effect_object_01', '800% 100%'),
  // The ice is nearly clear, so it needs a blue behind it.
  freeze: {
    ...cut('missile_fish_effect_object_01', '400% 100%'),
    position: '58% 0',
    color: '#4aa8e0',
  },
  root: {
    ...cut('missile_fish_effect_object_01', '250% 63%'),
    position: '35% 50%',
    color: '#1d5fb8',
  },
  boost: { url: getItemUrl('damage15') },
  rage: cut('missile_flyingdagger_effect_object_01', '150% 400%'),
};
const NAMES = {
  poison: 'Poisoned',
  stun: 'Dizzy',
  freeze: 'Frozen',
  root: 'Frozen solid',
  boost: 'Stronger and tougher',
  rage: 'Enraged',
} as const;
const KINDS = ['poison', 'stun', 'freeze', 'root', 'boost', 'rage'] as const;

/** What hits left on a character, with the turns each still lasts. */
const StatusIcons: React.FC<{ character: TCharacter }> = ({ character }) => {
  const shown = KINDS.flatMap((kind): { kind: TEffect; turns?: number }[] => {
    if (kind === 'rage') return isEnraged(character) ? [{ kind }] : [];
    const turns = character.statuses[kind];
    return turns ? [{ kind, turns }] : [];
  });
  return (
    <ul className="m-0 flex list-none gap-1 p-0">
      {shown.map(({ kind, turns }) => {
        const { url, size = '100% 100%', position, color } = PICTURES[kind];
        const stacks = kind === 'poison' ? getPoisonStacks(character) : 1;
        const isGood = kind === 'boost' || kind === 'rage';
        return (
          <EffectTip key={kind} name={t(NAMES[kind])} lines={describeStatus(kind, turns, stacks)}>
            <li
              className={`relative size-6.5 rounded border bg-black/60 p-0.5 ${isGood ? 'border-lime-400' : 'border-red-500'}`}
            >
              <span
                role="img"
                aria-label={t(NAMES[kind])}
                className="block size-full bg-no-repeat"
                style={{
                  backgroundImage: `url(${url})`,
                  backgroundSize: size,
                  backgroundPosition: position,
                  backgroundColor: color,
                }}
              />
              {stacks > 1 && (
                <b className="absolute -top-1 -left-0.5 text-[11px] leading-none text-lime-300 [text-shadow:0_0_2px_#000,0_0_2px_#000,0_0_2px_#000]">
                  x{stacks}
                </b>
              )}
              <b className="absolute -right-0.5 -bottom-1 text-[11px] leading-none text-white [text-shadow:0_0_2px_#000,0_0_2px_#000,0_0_2px_#000]">
                {turns}
              </b>
            </li>
          </EffectTip>
        );
      })}
    </ul>
  );
};

export default StatusIcons;
