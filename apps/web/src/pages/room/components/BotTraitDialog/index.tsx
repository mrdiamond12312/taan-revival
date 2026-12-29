import { BOT_TRAITS, type TBotTrait } from '@taan/game';

import GlassDialog from '@/components/GlassDialog';
import { place } from '@/helpers/place';
import { t, type TText } from '@/helpers/translate';

const TRAIT_TEXTS = {
  brute: { name: 'Bully', about: 'Goes for whoever is near, with every item it has.' },
  hunter: { name: 'Hunter', about: 'Goes for the weak.' },
  avenger: { name: 'Avenger', about: 'Hits back at whoever hurt it.' },
  collector: { name: 'Collector', about: 'Goes out of its way for gifts.' },
  careful: {
    name: 'Careful',
    about: 'Keeps away from its own explosions, and items for sure hits.',
  },
  joker: { name: 'Joker', about: 'Nobody knows whom it aims at next.' },
  pissed: {
    name: 'Pissed 🐄',
    about: 'High shots against the wind that dig, so that you lose your angle.',
  },
  direct: { name: 'Straight', about: 'Low, straight shots.' },
  cocky: { name: 'Cocky', about: 'Picks a fight with the healthiest.' },
} as const satisfies Record<TBotTrait, { name: TText; about: TText }>;

type TBotTraitDialogProps = {
  name: string;
  trait?: TBotTrait;
  onSelect: (trait: TBotTrait) => void;
  onClose: () => void;
};

const BotTraitDialog: React.FC<TBotTraitDialogProps> = ({ name, trait, onSelect, onClose }) => (
  <GlassDialog
    label={t('Choose the character of {name}', { name })}
    width={400}
    height={432}
    onClose={onClose}
  >
    <ul className="flex flex-col gap-1" style={place(8, 32, 384)}>
      {BOT_TRAITS.map((id) => (
        <li key={id}>
          <button
            type="button"
            aria-pressed={id === trait}
            data-sound="select"
            className="h-9.5 w-full cursor-pointer rounded border border-white/20 px-2 text-left leading-4 hover:bg-white/15 aria-pressed:border-amber-300 aria-pressed:bg-amber-300/20"
            onClick={() => {
              onSelect(id);
            }}
            onDoubleClick={onClose}
          >
            <strong className="block">{t(TRAIT_TEXTS[id].name)}</strong>
            <span className="block truncate text-xs text-white/80">{t(TRAIT_TEXTS[id].about)}</span>
          </button>
        </li>
      ))}
    </ul>
  </GlassDialog>
);

export default BotTraitDialog;
