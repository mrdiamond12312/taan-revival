import type { TRoomSummary } from '@taan/game';

import Digits from '@/components/Digits';
import MapPicture from '@/components/MapPicture';
import { getMapName } from '@/constants/map-names';
import { getUiUrl } from '@/constants/ui-art';
import { place } from '@/helpers/place';
import { t } from '@/helpers/translate';

type TRoomRowProps = {
  room: TRoomSummary;
  number: number;
  isSelected: boolean;
  onSelect: () => void;
  onJoin: () => void;
};

const RoomRow: React.FC<TRoomRowProps> = ({ room, number, isSelected, onSelect, onJoin }) => {
  const { name, mode, mapId, players, capacity, isPlaying } = room;
  const openArt = mode === 'mission' ? 'row-mission' : 'row-waiting';
  const waitingArt = isSelected ? `${openArt}-hover` : openArt;
  return (
    <button
      type="button"
      aria-label={t('{name}, {mode}, map {map}, {count} of {capacity} players, {status}', {
        name,
        mode: t(mode),
        map: getMapName(mapId),
        count: players.length,
        capacity,
        status: t(isPlaying ? 'playing' : 'waiting'),
      })}
      aria-pressed={isSelected}
      className="relative block h-8 w-[616px] cursor-pointer bg-no-repeat text-left hover:brightness-105"
      style={{ backgroundImage: `url(${getUiUrl(isPlaying ? 'row-playing' : waitingArt)})` }}
      onClick={onSelect}
      onDoubleClick={onJoin}
    >
      <span className="text-center" style={place(0, 5, 54)}>
        <Digits art="room" value={number} />
      </span>
      <span className="truncate" style={place(64, 6, 230)}>
        {name}
      </span>
      <MapPicture mapId={mapId} kind="name" style={place(302, 2, 112, 27)} />
      <img
        src={getUiUrl(mode === 'mission' ? 'icon-mission' : 'icon-versus')}
        alt=""
        style={place(420, 0)}
      />
      {mode !== 'mission' && <img src={getUiUrl(`icon-${mode}`)} alt="" style={place(498, 0)} />}
      <span className="flex justify-end" style={place(549, 7, 20)}>
        <Digits art="user-count" value={players.length} />
      </span>
      <span style={place(580, 7)}>
        <Digits art="user-count" value={capacity} />
      </span>
      <span
        title={players.join(', ')}
        style={{
          ...place(593, 6, 17, 17),
          backgroundImage: `url(${getUiUrl('button-room-info')})`,
          backgroundSize: '100% 400%',
        }}
      />
    </button>
  );
};

export default RoomRow;
