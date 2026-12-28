import type { TLobbyPlayer, TRoom, TRoomSummary } from '@taan/game';
import { keepPreviousData, skipToken, useMutation, useQuery } from '@tanstack/react-query';

import { LOBBY_PLAYERS_KEY, ROOM_INFO_KEY, ROOMS_KEY } from '@/services/rooms/api-path';
import {
  createRoom,
  getRoomInfo,
  getRooms,
  invite,
  joinRoom,
  leaveRoom,
  startMatch,
  updateRoom,
} from '@/services/rooms/api-services';
import { useUpdateSession } from '@/services/session/services';

/** Asked for only when there are none: the server pushes them. */
export const useRooms = () =>
  useQuery({ queryKey: ROOMS_KEY, queryFn: getRooms, staleTime: Infinity });

/** Asked for again whenever the room looks different in the lobby. */
export const useRoomInfo = (room: TRoomSummary) =>
  useQuery({
    queryKey: [ROOM_INFO_KEY, room],
    queryFn: () => getRoomInfo(room.id),
    placeholderData: keepPreviousData,
    gcTime: 0,
    retry: false,
  });

/** The server pushes them. */
export const useLobbyPlayers = () =>
  useQuery<TLobbyPlayer[]>({ queryKey: LOBBY_PLAYERS_KEY, queryFn: skipToken });

const useRoomMutation = <TBody>(mutationFn: (body: TBody) => Promise<TRoom>) => {
  const updateSession = useUpdateSession();
  return useMutation({
    mutationFn,
    onSuccess: (room) => {
      updateSession({ room, invitation: undefined });
    },
  });
};

export const useCreateRoom = () => useRoomMutation(createRoom);
export const useJoinRoom = () => useRoomMutation(joinRoom);
export const useUpdateRoom = () => useRoomMutation(updateRoom);

export const useInvite = () => useMutation({ mutationFn: invite });

export const useLeaveRoom = () => {
  const updateSession = useUpdateSession();
  return useMutation({
    mutationFn: leaveRoom,
    onSuccess: () => {
      updateSession({ room: null, match: null });
    },
  });
};

/** The server answers everyone in the room with `match:started`. */
export const useStartMatch = () => useMutation({ mutationFn: startMatch });
