import { useState } from 'react';

import GameButton from '@/components/GameButton';
import GlassDialog from '@/components/GlassDialog';
import LevelBadge from '@/components/LevelBadge';
import { place } from '@/helpers/place';
import { t } from '@/helpers/translate';
import { useFriends } from '@/services/friends/services';
import { useInvite, useLobbyPlayers } from '@/services/rooms/services';

type TInviteDialogProps = { onClose: () => void };

/** Everyone in the lobby, friends first, in rows like the messenger's. */
const InviteDialog: React.FC<TInviteDialogProps> = ({ onClose }) => {
  const { data: players = [] } = useLobbyPlayers();
  const friendIds = new Set(useFriends().data?.friends.map(({ id }) => id));
  const { mutate: invite } = useInvite();
  const [invitedIds, setInvitedIds] = useState<string[]>([]);
  const sorted = [
    ...players.filter(({ id }) => friendIds.has(id)),
    ...players.filter(({ id }) => !friendIds.has(id)),
  ];
  return (
    <GlassDialog label={t('Invite players')} width={340} height={400} onClose={onClose}>
      <ul className="game-scroll" style={place(8, 34, 324, 356)}>
        {sorted.map(({ id, name, level }) => {
          const isInvited = invitedIds.includes(id);
          const about = [friendIds.has(id) && t('Friend'), isInvited && t('Invited')]
            .filter(Boolean)
            .join(' · ');
          return (
            <li
              key={id}
              className="relative flex h-6.5 items-center gap-1 border-b border-white/30 pr-1 pl-11 hover:bg-white/10"
            >
              <LevelBadge level={level} style={place(2, -8)} />
              <span className="relative min-w-0 flex-1 truncate">
                {name}
                {about && <span className="text-amber-200"> ({about})</span>}
              </span>
              <GameButton
                art="invite"
                label={t('Invite {name}', { name })}
                disabled={isInvited}
                onClick={() => {
                  invite(id, {
                    onSuccess: () => {
                      setInvitedIds((ids) => [...ids, id]);
                    },
                  });
                }}
              />
            </li>
          );
        })}
        {players.length === 0 && (
          <li className="px-4 py-6 text-center">{t('Nobody is in the lobby now.')}</li>
        )}
      </ul>
    </GlassDialog>
  );
};

export default InviteDialog;
