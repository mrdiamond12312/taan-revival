import { useState } from 'react';

import CountBadge from '@/components/CountBadge';
import GameButton from '@/components/GameButton';
import MessengerDialog from '@/components/Messenger/components/MessengerDialog';
import { t } from '@/helpers/translate';
import { useFriends } from '@/services/friends/services';

type TMessengerProps = {
  art: 'menu-messenger' | 'messenger';
  style: React.CSSProperties;
  /** Only where there is a chat to write in. */
  canWhisper?: boolean;
};

/** The button with the two people, which tells how many want to be friends, and its window. */
const Messenger: React.FC<TMessengerProps> = ({ art, style, canWhisper = false }) => {
  const [isOpen, setIsOpen] = useState(false);
  const count = useFriends().data?.requests.length ?? 0;
  return (
    <>
      <div style={style}>
        <GameButton
          art={art}
          label={[t('Messenger'), count && t('{count} requests', { count })]
            .filter(Boolean)
            .join(', ')}
          onClick={() => {
            setIsOpen(true);
          }}
        />
        <CountBadge count={count} />
      </div>
      {isOpen && (
        <MessengerDialog
          canWhisper={canWhisper}
          onClose={() => {
            setIsOpen(false);
          }}
        />
      )}
    </>
  );
};

export default Messenger;
