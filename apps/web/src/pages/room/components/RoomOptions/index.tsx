import {
  MISSION_IDS,
  RANDOM_MAP,
  TURN_TIMES,
  type TMode,
  type TRoom,
  type TRoomUpdate,
} from '@taan/game';
import { useState } from 'react';

import GameButton from '@/components/GameButton';
import GameDialog from '@/components/GameDialog';
import MapPicture from '@/components/MapPicture';
import ModePicker from '@/components/ModePicker';
import { getUiUrl } from '@/constants/ui-art';
import { place } from '@/helpers/place';
import { t, translateMessage } from '@/helpers/translate';
import { useMapIds } from '@/services/maps/services';

type TRoomOptionsProps = {
  room: TRoom;
  onSelect: (change: TRoomUpdate) => void;
  onClose: () => void;
};

const RoomOptions: React.FC<TRoomOptionsProps> = ({ room, onSelect, onClose }) => {
  const isMission = room.mode === 'mission';
  const maps = useMapIds();
  const choices = isMission ? MISSION_IDS : maps.data && [RANDOM_MAP, ...maps.data];
  const [chosenId, setChosenId] = useState(room.mapId);
  const [mode, setMode] = useState<TMode>(room.mode);
  const [turnTime, setTurnTime] = useState(room.turnTime);
  return (
    <GameDialog
      art="dialog-options"
      label={t('Room options')}
      width={688}
      height={684}
      onClose={onClose}
    >
      <ModePicker mode={mode} onSelect={setMode} left={47} top={85} />
      <div role="group" aria-label={t('Turn time')} style={place(318, 84, 300, 72)}>
        <p className="font-bold">{t('Turn time')}</p>
        <div className="mt-2 flex gap-1">
          {TURN_TIMES.map((time) => (
            <button
              key={time}
              type="button"
              aria-pressed={time === turnTime}
              className="flex-1 cursor-pointer rounded border border-amber-900/40 bg-amber-50/70 py-1 text-xs font-semibold hover:brightness-105 aria-pressed:bg-amber-800 aria-pressed:text-amber-50"
              onClick={() => {
                setTurnTime(time);
              }}
            >
              {t('{count} s', { count: time / 1000 })}
            </button>
          ))}
        </div>
      </div>
      <MapPicture mapId={chosenId} kind="picture" style={place(52, 187, 299, 111)} />
      <MapPicture mapId={chosenId} kind="name" style={place(368, 187, 200, 27)} />
      {maps.error && (
        <p role="alert" style={place(368, 230, 240)}>
          {translateMessage(maps.error.message)}
        </p>
      )}
      <ul
        className="game-scroll grid snap-y snap-mandatory auto-rows-[48px] grid-cols-[repeat(4,134px)] gap-y-[5px]"
        // Five whole rows, which stop on the plates of the picture.
        style={place(55, 313, 551, 260)}
      >
        {choices?.map((id) => (
          <li key={id} className="snap-start">
            <button
              type="button"
              aria-pressed={id === chosenId}
              data-sound="list"
              className="relative h-12 w-[130px] cursor-pointer overflow-hidden rounded text-amber-100 hover:brightness-110"
              onClick={() => {
                setChosenId(id);
              }}
            >
              <MapPicture mapId={id} kind="picture" />
              {id === chosenId && (
                <img src={getUiUrl('map-selected')} alt="" className="absolute inset-0 size-full" />
              )}
            </button>
          </li>
        ))}
      </ul>
      <GameButton
        art="ok"
        label={t('Use these')}
        style={place(545, 592)}
        onClick={() => {
          if (chosenId !== room.mapId || mode !== room.mode || turnTime !== room.turnTime) {
            onSelect({ mapId: chosenId, mode, turnTime });
          }
          onClose();
        }}
      />
      <GameButton art="close" label={t('Close')} style={place(625, 30)} onClick={onClose} />
    </GameDialog>
  );
};

export default RoomOptions;
