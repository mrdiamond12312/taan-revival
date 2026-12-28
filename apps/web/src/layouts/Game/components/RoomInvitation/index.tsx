import type { TInvitation } from '@taan/game';

import { t } from '@/helpers/translate';
import Prompt from '@/layouts/Game/components/Prompt';
import { useJoinRoom } from '@/services/rooms/services';
import { useUpdateSession } from '@/services/session/services';

type TRoomInvitationProps = { invitation: TInvitation };

const RoomInvitation: React.FC<TRoomInvitationProps> = ({
  invitation: { roomId, roomName, from },
}) => {
  const joinRoom = useJoinRoom();
  const updateSession = useUpdateSession();
  const forget = () => {
    updateSession({ invitation: undefined });
  };
  return (
    <Prompt
      text={t('{name} invites you to {room}. Join?', { name: from, room: roomName })}
      acceptLabel={t('Join')}
      isPending={joinRoom.isPending}
      onAccept={() => {
        // A room that is gone or full by now is not worth asking about again.
        joinRoom.mutate(roomId, { onError: forget });
      }}
      onRefuse={forget}
    />
  );
};

export default RoomInvitation;
