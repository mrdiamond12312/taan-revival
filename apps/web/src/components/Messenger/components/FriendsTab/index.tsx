import { CHARACTER_NAME } from '@taan/game';
import { useState } from 'react';

import AskDialog from '@/components/AskDialog';
import ConfirmIcon from '@/components/ConfirmIcon';
import IconButton from '@/components/IconButton';
import MemberRow from '@/components/Messenger/components/MemberRow';
import type { TTabProps } from '@/components/Messenger/components/MessengerDialog';
import { place } from '@/helpers/place';
import { t } from '@/helpers/translate';
import { useAddFriend, useFriends, useRemoveFriend } from '@/services/friends/services';

const HEADING = 'flex h-6.5 items-center border-b border-white/30 px-1';

/** Who asks to be a friend, then the friends who are here, then the others. */
const FriendsTab: React.FC<TTabProps> = ({ onWhisper, onInfo }) => {
  const { data, error } = useFriends(true);
  const addFriend = useAddFriend();
  const removeFriend = useRemoveFriend();
  const [isAdding, setIsAdding] = useState(false);
  const { friends = [], requests = [] } = data ?? {};
  const groups = [
    { label: t('Online'), members: friends.filter((friend) => friend.place !== 'offline') },
    { label: t('Offline'), members: friends.filter((friend) => friend.place === 'offline') },
  ];
  return (
    <>
      <ul className="game-scroll" style={place(2, 4, 390, 390)}>
        {requests.length > 0 && (
          <li className={HEADING}>
            {t('Requests')} ({requests.length})
          </li>
        )}
        {requests.map((player) => (
          <li
            key={player.id}
            className="flex h-6.5 items-center gap-1 border-b border-white/30 px-1"
          >
            <span className="min-w-0 flex-1 truncate pl-10 text-amber-200">{player.name}</span>
            <IconButton
              icon="info"
              label={t('View info')}
              onClick={() => {
                onInfo(player.id);
              }}
            />
            <IconButton
              icon="yes"
              label={t('Accept')}
              disabled={addFriend.isPending}
              onClick={() => {
                addFriend.mutate(player.name);
              }}
            />
            <IconButton
              icon="no"
              label={t('Refuse')}
              disabled={removeFriend.isPending}
              onClick={() => {
                removeFriend.mutate(player.id);
              }}
            />
          </li>
        ))}
        {groups.map(({ label, members }) => (
          <li key={label}>
            <h3 className={`m-0 text-[13px] font-normal ${HEADING}`}>{label}</h3>
            <ul>
              {members.map((friend) => (
                <MemberRow
                  key={friend.id}
                  player={friend}
                  onWhisper={
                    onWhisper &&
                    (() => {
                      onWhisper(friend.name);
                    })
                  }
                  onInfo={() => {
                    onInfo(friend.id);
                  }}
                >
                  <ConfirmIcon
                    icon="no"
                    label={t('End the friendship with {name}', { name: friend.name })}
                    question={t('End the friendship with {name}?', { name: friend.name })}
                    onConfirm={() => {
                      removeFriend.mutate(friend.id);
                    }}
                  />
                </MemberRow>
              ))}
              {members.length === 0 && (
                <li className={HEADING}>
                  {error?.message ?? (data ? t('<No friends here now>') : t('Loading'))}
                </li>
              )}
            </ul>
          </li>
        ))}
      </ul>
      <button
        type="button"
        className="glass-button"
        style={place(300, 407, 85)}
        onClick={() => {
          setIsAdding(true);
        }}
      >
        {t('Add friend')}
      </button>
      {isAdding && (
        <AskDialog
          label={t('Add friend')}
          text={t('Name of a friend')}
          maxLength={12}
          isValid={(name) => CHARACTER_NAME.test(name)}
          isPending={addFriend.isPending}
          onSubmit={(name) => {
            addFriend.mutate(name, {
              onSuccess: () => {
                setIsAdding(false);
              },
            });
          }}
          onClose={() => {
            setIsAdding(false);
          }}
        />
      )}
    </>
  );
};

export default FriendsTab;
