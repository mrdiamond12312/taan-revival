import { PART } from '@taan/game';

import GameButton from '@/components/GameButton';
import GameScreen from '@/components/GameScreen';
import ItemIcon from '@/components/ItemIcon';
import ItemTip from '@/components/ItemTip';
import Portrait from '@/components/Portrait';
import { place } from '@/helpers/place';
import { t } from '@/helpers/translate';
import { useCharacter } from '@/pages/character/hooks/useCharacter';
import type { TProfile } from '@/services/auth/api-services';

/** The original's rows, with their squares in its picture. */
const ROWS = [
  { type: PART.hair, label: t('Hair'), top: 198 },
  { type: PART.eye, label: t('Eyes'), top: 286 },
  { type: PART.mouth, label: t('Mouth'), top: 374 },
  { type: PART.clothes, label: t('Clothes'), top: 462 },
];
/** The original gives these only later, in its shop: around the character, as in the bag. */
const EXTRAS = [
  { type: PART.hat, label: t('Hat'), left: 272, top: 246 },
  { type: PART.glasses, label: t('Glasses'), left: 272, top: 306 },
  { type: PART.ear, label: t('Ears'), left: 272, top: 366 },
  { type: PART.costume, label: t('Costume'), left: 474, top: 246 },
  { type: PART.face, label: t('Face'), left: 474, top: 306 },
  { type: PART.head, label: t('Skin'), left: 474, top: 366 },
];
const SEXES = [
  { sex: 1, art: 'shop-man', label: t('Man'), left: 324 },
  { sex: 2, art: 'shop-woman', label: t('Woman'), left: 396 },
] as const;

type TCharacterProps = { profile: TProfile };

/** The first thing a new player does. */
const Character: React.FC<TCharacterProps> = ({ profile }) => {
  const character = useCharacter(profile);
  const { part, outfit, sex } = character;

  const renderSlot = (type: number, label: string, style: React.CSSProperties) => {
    const item = character.getWorn(type);
    const title = item ? `${label}: ${item.name}` : label;
    return (
      <ItemTip item={item} worn={outfit}>
        <button
          type="button"
          aria-label={title}
          aria-pressed={type === part}
          className="cursor-pointer overflow-hidden rounded text-[11px] leading-3 hover:brightness-110 aria-pressed:outline-3 aria-pressed:outline-[#e0500a]"
          style={style}
          onClick={() => {
            character.setPart(type);
          }}
        >
          {item ? <ItemIcon itemId={item.id} /> : label}
        </button>
      </ItemTip>
    );
  };

  return (
    <GameScreen art="bg-character">
      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          character.submit();
        }}
      >
        <h1 className="sr-only">{t('Make your character')}</h1>
        {SEXES.map((other) => (
          <GameButton
            key={other.sex}
            art={other.art}
            label={other.label}
            aria-pressed={other.sex === sex}
            style={place(other.left, 192)}
            onClick={() => {
              character.setSex(other.sex);
            }}
          />
        ))}
        <Portrait playerId={character.id} outfit={outfit} sex={sex} x={398} y={424} />
        {EXTRAS.map(({ type, label, left, top }) => (
          <div key={type}>
            {renderSlot(type, label, {
              ...place(left, top, 48, 48),
              background: '#e4dfc9',
              border: '1px solid #a9743a',
            })}
          </div>
        ))}
        {ROWS.map(({ type, label, top }) => (
          <div key={type} role="group" aria-label={label}>
            <GameButton
              art="character-previous"
              label={t('Previous: {part}', { part: label })}
              style={place(621, top + 21)}
              onClick={() => {
                character.step(type, -1);
              }}
            />
            {renderSlot(type, label, place(652, top, 70, 70))}
            <GameButton
              art="character-next"
              label={t('Next: {part}', { part: label })}
              style={place(725, top + 21)}
              onClick={() => {
                character.step(type, 1);
              }}
            />
          </div>
        ))}

        <input
          autoFocus
          aria-label={t('Character name')}
          aria-invalid={character.isNameWrong}
          aria-describedby="characterProblem"
          autoComplete="off"
          value={character.name}
          className="bg-transparent px-2 outline-none"
          style={place(324, 473, 178, 19)}
          onChange={({ target }) => {
            character.changeName(target.value);
          }}
        />
        <p
          id="characterProblem"
          role="status"
          className={`text-center text-xs ${character.problem ? 'text-[#8f1409]' : ''}`}
          style={place(288, 498, 220)}
        >
          {character.problem ?? t('Others see this name, never your ID')}
        </p>

        <div
          role="group"
          aria-label={[...ROWS, ...EXTRAS].find(({ type }) => type === part)?.label}
          className="flex flex-wrap content-start gap-1 game-scroll rounded border border-[#a9743a] bg-[#f8e6ba] p-1.5"
          style={place(222, 588, 590, 112)}
        >
          {character.canBeEmpty && (
            <button
              type="button"
              aria-pressed={!character.getWorn(part)}
              className="size-12 cursor-pointer rounded bg-[#e4dfc9] text-[11px] leading-3 aria-pressed:outline-3 aria-pressed:outline-[#e0500a]"
              onClick={() => {
                character.choose(part, undefined);
              }}
            >
              {t('Nothing')}
            </button>
          )}
          {character.choices.map((item) => (
            <ItemTip key={item.id} item={item} worn={outfit}>
              <button
                type="button"
                aria-label={item.name}
                aria-pressed={outfit.includes(item.id)}
                className="size-12 cursor-pointer overflow-hidden rounded bg-[#e4dfc9] hover:brightness-110 aria-pressed:outline-3 aria-pressed:outline-[#e0500a]"
                onClick={() => {
                  character.choose(part, item.id);
                }}
              >
                <ItemIcon itemId={item.id} />
              </button>
            </ItemTip>
          ))}
        </div>

        <GameButton
          type="submit"
          art="character-ok"
          label={t('Confirm')}
          disabled={character.isPending}
          style={place(420, 706)}
        />
        <button
          type="button"
          className="word-button"
          style={place(880, 718)}
          onClick={character.logout}
        >
          {t('Log out')}
        </button>
      </form>
    </GameScreen>
  );
};

export default Character;
