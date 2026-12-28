import { useState } from 'react';

import GlassDialog from '@/components/GlassDialog';
import FriendsTab from '@/components/Messenger/components/FriendsTab';
import GuildTab from '@/components/Messenger/components/GuildTab';
import MatesTab from '@/components/Messenger/components/MatesTab';
import PlayerInfo from '@/components/PlayerInfo';
import { getUiUrl } from '@/constants/ui-art';
import { place } from '@/helpers/place';
import { t } from '@/helpers/translate';
import { useWhisper } from '@/services/chat/services';

export type TTabProps = {
  /** Only where there is a chat to write in. */
  onWhisper: ((name: string) => void) | undefined;
  onInfo: (id: string) => void;
};

/** The original's tabs and their places, from its `htab_messenger.xml`. */
const TABS = [
  { id: 'friends', label: t('Friends'), left: 3, width: 72 },
  { id: 'mates', label: t('Soul mates'), left: 78, width: 112 },
  { id: 'guild', label: t('Guild'), left: 193, width: 72 },
] as const;

type TMessengerDialogProps = { canWhisper: boolean; onClose: () => void };

/** Friends, soul mates and the guild, and where everyone is. */
const MessengerDialog: React.FC<TMessengerDialogProps> = ({ canWhisper, onClose }) => {
  const { startWhisper } = useWhisper();
  const [tab, setTab] = useState<(typeof TABS)[number]['id']>('friends');
  const [shownId, setShownId] = useState<string>();
  const onWhisper = canWhisper
    ? (name: string) => {
        onClose();
        startWhisper(name);
      }
    : undefined;
  return (
    <GlassDialog label={t('Messenger')} width={400} height={505} onClose={onClose}>
      {TABS.map(({ id, label, left, width }) => (
        <button
          key={id}
          type="button"
          aria-pressed={id === tab}
          className="cursor-pointer text-center hover:brightness-125"
          style={{
            ...place(left, 31, width, 23),
            borderImage: `url(${getUiUrl(id === tab ? 'messenger-tab-on' : 'messenger-tab')}) 3 fill / 3px`,
          }}
          onClick={() => {
            setTab(id);
          }}
        >
          {label}
        </button>
      ))}
      <div
        style={{
          ...place(3, 54, 395, 448),
          borderImage: `url(${getUiUrl('messenger-page')}) 3 fill / 3px`,
        }}
      >
        {tab === 'friends' && <FriendsTab onWhisper={onWhisper} onInfo={setShownId} />}
        {tab === 'mates' && <MatesTab />}
        {tab === 'guild' && <GuildTab onWhisper={onWhisper} onInfo={setShownId} />}
      </div>
      {shownId && (
        <PlayerInfo
          playerId={shownId}
          onClose={() => {
            setShownId(undefined);
          }}
        />
      )}
    </GlassDialog>
  );
};

export default MessengerDialog;
