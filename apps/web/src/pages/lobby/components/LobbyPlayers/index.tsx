import { Dropdown } from 'antd';
import { useState } from 'react';

import Icon from '@/components/Icon';
import LevelBadge from '@/components/LevelBadge';
import PlayerInfo from '@/components/PlayerInfo';
import { getUiUrl } from '@/constants/ui-art';
import { place } from '@/helpers/place';
import { t } from '@/helpers/translate';
import { useProfile } from '@/services/auth/services';
import { useWhisper } from '@/services/chat/services';
import { useAddFriend, useFriends } from '@/services/friends/services';
import { useLobbyPlayers } from '@/services/rooms/services';

/** Everyone who is in the lobby now. A click opens what can be done with them. */
const LobbyPlayers: React.FC = () => {
  const { data: players = [] } = useLobbyPlayers();
  const myId = String(useProfile().data?.id);
  const friends = useFriends().data?.friends ?? [];
  const { mutate: addFriend } = useAddFriend();
  const { startWhisper } = useWhisper();
  const [shownId, setShownId] = useState<string>();
  return (
    <>
      <ul
        aria-label={t('Players in the lobby')}
        className="game-scroll font-readable"
        style={place(742, 343, 212, 312)}
      >
        {players.map(({ id, name, level, sex }) => {
          const isMan = sex === 1;
          const others = [
            {
              key: 'add',
              icon: <Icon name="add" />,
              label: t('Add friend'),
              disabled: friends.some((friend) => friend.id === id),
              onClick: () => {
                addFriend(name);
              },
            },
            {
              key: 'whisper',
              icon: <Icon name="lock" />,
              label: t('Whisper'),
              onClick: () => {
                startWhisper(name);
              },
            },
          ];
          const info = {
            key: 'info',
            icon: <Icon name="info" />,
            label: t('View info'),
            onClick: () => {
              setShownId(id);
            },
          };
          return (
            <li key={id}>
              <Dropdown
                trigger={['click']}
                menu={{
                  items: id === myId ? [info] : [...others, info],
                  className: 'min-w-40 border border-amber-800/60 font-readable!',
                }}
              >
                <button
                  type="button"
                  className="relative block h-6 w-full cursor-pointer overflow-hidden text-left hover:bg-amber-200/70 aria-expanded:bg-amber-200/70"
                >
                  <LevelBadge level={level} style={place(0, -6)} />
                  <span className="truncate" style={place(40, 2, 128)}>
                    {name}
                  </span>
                  <img
                    src={getUiUrl(isMan ? 'icon-male' : 'icon-female')}
                    alt={t(isMan ? 'Man' : 'Woman')}
                    style={place(172, 4)}
                  />
                </button>
              </Dropdown>
            </li>
          );
        })}
      </ul>
      {shownId && (
        <PlayerInfo
          playerId={shownId}
          onClose={() => {
            setShownId(undefined);
          }}
        />
      )}
    </>
  );
};

export default LobbyPlayers;
