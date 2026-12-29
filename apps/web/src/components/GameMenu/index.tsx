import { useState } from 'react';
import { useNavigate } from 'react-router';

import Bag from '@/components/Bag';
import BingoDialog from '@/components/BingoDialog';
import CountBadge from '@/components/CountBadge';
import GameButton from '@/components/GameButton';
import MailDialog from '@/components/MailDialog';
import Messenger from '@/components/Messenger';
import OptionsDialog from '@/components/OptionsDialog';
import { PATH } from '@/constants/path';
import type { TButtonArt } from '@/constants/ui-art';
import { place } from '@/helpers/place';
import { t } from '@/helpers/translate';
import { useLetters } from '@/services/mail/services';

type TGameMenuProps = {
  exitArt: 'menu-exit' | 'menu-back';
  exitLabel: string;
  isExiting: boolean;
  onExit: () => void;
  isInShop?: boolean;
};

/** The original's features that are not here yet, where it has them. */
const MISSING: { art: TButtonArt; label: string; left: number }[] = [
  { art: 'menu-diary', label: t('Diary'), left: 640 },
  { art: 'menu-help', label: t('Help'), left: 821 },
  { art: 'menu-channel', label: t('Channel'), left: 881 },
];
const TOP = 694;

const GameMenu: React.FC<TGameMenuProps> = ({
  exitArt,
  exitLabel,
  isExiting,
  onExit,
  isInShop = false,
}) => {
  const navigate = useNavigate();
  const [isBagOpen, setIsBagOpen] = useState(false);
  const [isBingoOpen, setIsBingoOpen] = useState(false);
  const [isMailOpen, setIsMailOpen] = useState(false);
  const unreadCount = useLetters().data?.filter(({ isRead }) => !isRead).length ?? 0;
  const [areOptionsOpen, setAreOptionsOpen] = useState(false);
  return (
    <nav aria-label={t('Menu')}>
      {!isInShop && (
        <GameButton
          art="menu-shop"
          label={t('Shop')}
          data-sound="open"
          style={place(52, TOP)}
          onClick={() => void navigate(PATH.SHOP)}
        />
      )}
      <GameButton
        art="menu-bingo"
        label={t('Bingo')}
        style={place(455, TOP)}
        onClick={() => {
          setIsBingoOpen(true);
        }}
      />
      <GameButton
        art="menu-inventory"
        label={t('Inventory')}
        style={place(517, TOP)}
        onClick={() => {
          setIsBagOpen(true);
        }}
      />
      <div style={place(578, TOP)}>
        <GameButton
          art="menu-mail"
          label={[t('Mail'), unreadCount && t('{count} unread', { count: unreadCount })]
            .filter(Boolean)
            .join(', ')}
          onClick={() => {
            setIsMailOpen(true);
          }}
        />
        <CountBadge count={unreadCount} />
      </div>
      {MISSING.map(({ art, label, left }) => (
        <GameButton
          key={art}
          disabled
          art={art}
          label={t('{name} (not available yet)', { name: label })}
          style={place(left, TOP)}
        />
      ))}
      <Messenger art="menu-messenger" canWhisper={!isInShop} style={place(700, TOP)} />
      <GameButton
        art="menu-option"
        label={t('Options')}
        style={place(761, TOP)}
        onClick={() => {
          setAreOptionsOpen(true);
        }}
      />
      <GameButton
        art={exitArt}
        label={exitLabel}
        data-sound={isInShop ? 'close' : undefined}
        disabled={isExiting}
        style={place(941, TOP)}
        onClick={onExit}
      />
      {areOptionsOpen && (
        <OptionsDialog
          onClose={() => {
            setAreOptionsOpen(false);
          }}
        />
      )}
      {isMailOpen && (
        <MailDialog
          onClose={() => {
            setIsMailOpen(false);
          }}
        />
      )}
      {isBingoOpen && (
        <BingoDialog
          onClose={() => {
            setIsBingoOpen(false);
          }}
        />
      )}
      {isBagOpen && (
        <Bag
          onClose={() => {
            setIsBagOpen(false);
          }}
        />
      )}
    </nav>
  );
};

export default GameMenu;
