import { RANDOM_MAP, type TMode } from '@taan/game';
import { useState } from 'react';
import { useForm } from 'react-hook-form';

import { useCreateRoomResolver } from '@/pages/lobby/components/CreateRoom/hooks/useCreateRoomResolver';
import { useCreateRoom } from '@/services/rooms/services';

const FIRST_MISSION = 'scarecrow1';

/** The original's own, from `lbs_prefix_roomname.xml`. */
const ROOM_NAMES = {
  versus: [
    'Cần tuyển pro !!',
    'Làm một trận chơi~',
    'Em gà lắm !!',
    'Blue Vs Red',
    'Ngon vào đây !',
  ],
  mission: ['Easy Clear', 'Here we go~', 'T.A.A.N.'],
};

const pickName = (isMission: boolean) => {
  const names = ROOM_NAMES[isMission ? 'mission' : 'versus'];
  return names[Math.floor(Math.random() * names.length)] ?? '';
};

export const useCreateRoomForm = (isMission: boolean) => {
  const createRoom = useCreateRoom();
  const [mode, setMode] = useState<TMode>(isMission ? 'mission' : 'item');
  const [name] = useState(() => pickName(isMission));
  const { control, handleSubmit } = useForm({
    resolver: useCreateRoomResolver(),
    defaultValues: { name },
  });

  return {
    control,
    mode,
    setMode,
    isPending: createRoom.isPending,
    onSubmit: handleSubmit((form) => {
      createRoom.mutate({ name: form.name, mode, mapId: isMission ? FIRST_MISSION : RANDOM_MAP });
    }),
  };
};
