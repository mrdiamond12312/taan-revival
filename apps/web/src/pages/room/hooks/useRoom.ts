import type { TRoomUpdate } from '@taan/game';
import { useState } from 'react';

import { useProfile } from '@/services/auth/services';
import { useLeaveRoom, useStartMatch, useUpdateRoom } from '@/services/rooms/services';
import { useSession } from '@/services/session/services';

export const useRoom = () => {
  const profile = useProfile();
  const room = useSession().data?.room;
  const updateRoom = useUpdateRoom();
  const leaveRoom = useLeaveRoom();
  const startMatch = useStartMatch();
  const [dialog, setDialog] = useState<
    'options' | 'invite' | { weaponOf: string } | { infoOf: string } | { traitOf: string }
  >();
  const me = room?.players.find(({ id }) => id === String(profile.data?.id));

  const armedId = typeof dialog === 'object' && 'weaponOf' in dialog ? dialog.weaponOf : undefined;
  const shapedId = typeof dialog === 'object' && 'traitOf' in dialog ? dialog.traitOf : undefined;

  return {
    room,
    me,
    /** Whose weapon is being chosen: this player, or a bot that is still there. */
    armed: room?.players.find(({ id }) => id === armedId),
    /** The bot whose character is being chosen, while it is still there. */
    shaped: room?.players.find(({ id }) => id === shapedId),
    isUpdating: updateRoom.isPending,
    changeTeam: () => {
      updateRoom.mutate({ team: me?.team === 1 ? 2 : 1 });
    },
    setReady: (isReady: boolean) => {
      updateRoom.mutate({ isReady });
    },
    change: (change: TRoomUpdate) => {
      updateRoom.mutate(change);
    },
    isLeaving: leaveRoom.isPending,
    leave: () => {
      leaveRoom.mutate(undefined);
    },
    isStarting: startMatch.isPending,
    start: () => {
      startMatch.mutate();
    },
    dialog,
    setDialog,
  };
};
