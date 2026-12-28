import type { TRoomSummary } from '@taan/game';
import { useState } from 'react';

import { t } from '@/helpers/translate';
import { useLogout, useProfile } from '@/services/auth/services';
import { useJoinRoom, useRooms } from '@/services/rooms/services';
import { useWardrobe } from '@/services/wardrobe/services';

const NO_FILTERS = { mapId: '', type: '', mode: '' };

const isOpen = ({ isPlaying, players, capacity }: TRoomSummary) =>
  !isPlaying && players.length < capacity;

export const useLobby = () => {
  const profile = useProfile();
  const wardrobe = useWardrobe().data;
  const logout = useLogout();
  const { data: rooms = [], error, isPending } = useRooms();
  const joinRoom = useJoinRoom();
  const [creating, setCreating] = useState<'versus' | 'mission'>();
  const [areOnlyOpenShown, setAreOnlyOpenShown] = useState(false);
  const [filters, setFilters] = useState(NO_FILTERS);
  const [selectedId, setSelectedId] = useState<string>();
  const [shownId, setShownId] = useState<string>();

  const openRooms = rooms.filter(isOpen);
  const selected = openRooms.find(({ id }) => id === selectedId);
  const join = (room: TRoomSummary | undefined) => {
    if (room && isOpen(room) && !joinRoom.isPending) joinRoom.mutate(room.id);
  };
  const emptyNotice = rooms.length === 0 ? t('No rooms yet. Create the first one.') : '';

  return {
    profile: profile.data,
    outfit: wardrobe?.worn,
    dyes: wardrobe?.dyes,
    /** With the numbers they have when all are shown. */
    rooms: rooms
      .map((room, index) => ({ room, number: index + 1 }))
      .filter(
        ({ room }) =>
          (!areOnlyOpenShown || isOpen(room)) &&
          (!filters.mapId || room.mapId === filters.mapId) &&
          (!filters.type || (room.mode === 'mission') === (filters.type === 'mission')) &&
          (!filters.mode || room.mode === filters.mode),
      ),
    mapIds: [...new Set([...rooms.map(({ mapId }) => mapId), filters.mapId])]
      .filter(Boolean)
      .sort(),
    filters,
    filter: (change: Partial<typeof NO_FILTERS>) => {
      setFilters({ ...filters, ...change });
    },
    notice: error?.message ?? (isPending ? t('Loading the rooms') : emptyNotice),
    selected,
    select: setSelectedId,
    join,
    /** Whose info is open, for as long as the room is there. */
    shown: rooms.find(({ id }) => id === shownId),
    setShownId,
    firstOpen: openRooms[0],
    isJoining: joinRoom.isPending,
    creating,
    setCreating,
    areOnlyOpenShown,
    toggleOnlyOpen: () => {
      setAreOnlyOpenShown(!areOnlyOpenShown);
    },
    isLoggingOut: logout.isPending,
    logout: () => {
      logout.mutate();
    },
  };
};
