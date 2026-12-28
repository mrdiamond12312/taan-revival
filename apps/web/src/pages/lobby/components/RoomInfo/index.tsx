import { getTeamSlots, type TRoomInfo, type TRoomSummary } from '@taan/game';

import LevelBadge from '@/components/LevelBadge';
import MapPicture from '@/components/MapPicture';
import PanelDialog from '@/components/PanelDialog';
import { getMapName } from '@/constants/map-names';
import { MODE_LABELS } from '@/constants/modes';
import { TEAMS } from '@/constants/team';
import { getUiUrl } from '@/constants/ui-art';
import { place } from '@/helpers/place';
import { t, translateMessage } from '@/helpers/translate';
import { useRoomInfo } from '@/services/rooms/services';

type TRoomInfoProps = { room: TRoomSummary; onClose: () => void };

const PlayerRow: React.FC<{ info: TRoomInfo; slot: number }> = ({ info, slot }) => {
  const player = info.players.find((other) => other.slot === slot);
  if (!player) {
    return (
      <li className="h-7 px-2 leading-7 text-ink/60">
        {t(info.closedSlots.includes(slot) ? 'Closed' : 'Empty')}
      </li>
    );
  }
  const { id, name, level, sex, botLevel, isReady } = player;
  const isHost = id === info.hostId;
  return (
    <li className="relative flex h-7 items-center gap-1 pr-1.5 pl-12">
      {level && <LevelBadge level={level} style={place(0, -5)} />}
      <span className="min-w-0 flex-1 truncate font-semibold" title={name}>
        {name}
      </span>
      {botLevel && <span className="text-xs">{t(botLevel)}</span>}
      {isHost && <img src={getUiUrl('text-host')} alt={t('Host')} />}
      {!isHost && !botLevel && isReady && !info.isPlaying && (
        <img src={getUiUrl(`text-ready-${player.team === 1 ? 'red' : 'blue'}`)} alt={t('Ready')} />
      )}
      {sex !== undefined && (
        <img
          src={getUiUrl(sex === 1 ? 'icon-male' : 'icon-female')}
          alt={t(sex === 1 ? 'Man' : 'Woman')}
        />
      )}
    </li>
  );
};

/** How a room is set up and who is in it, for those in the lobby. */
const RoomInfo: React.FC<TRoomInfoProps> = ({ room, onClose }) => {
  const { data: info, error } = useRoomInfo(room);
  const isMission = room.mode === 'mission';
  const settings = [
    { label: t('Map'), value: getMapName(room.mapId) },
    { label: t('Mode'), value: t(isMission ? 'Mission' : MODE_LABELS[room.mode]) },
    ...(info
      ? [{ label: t('Turn time'), value: t('{count} s', { count: info.turnTime / 1000 }) }]
      : []),
    ...(info && isMission
      ? [{ label: t('Difficulty of the mission'), value: t(info.difficulty) }]
      : []),
    { label: t('Players'), value: `${room.players.length}/${room.capacity}` },
    { label: t('Status'), value: t(room.isPlaying ? 'playing' : 'waiting') },
  ];
  // Scarecrows have the places of the other team.
  const teams = isMission ? ([2] as const) : ([1, 2] as const);
  return (
    <PanelDialog label={t('Room info')} width={540} height={332} onClose={onClose}>
      <h2 className="m-0 truncate px-1 text-base/6 font-bold">{room.name}</h2>
      <div className="flex gap-3">
        <div className="h-[111px] w-[240px] shrink-0 overflow-hidden rounded border-2 border-amber-900/60">
          <MapPicture mapId={room.mapId} kind="picture" />
        </div>
        <dl className="m-0 flex-1 text-[13px]/[18px]">
          {settings.map(({ label, value }) => (
            <div key={label} className="flex justify-between gap-2 border-b border-amber-900/20">
              <dt>{label}</dt>
              <dd className="m-0 text-right font-semibold first-letter:uppercase">{value}</dd>
            </div>
          ))}
        </dl>
      </div>
      {info ? (
        <div className="flex gap-3">
          {teams.map((team) => (
            <section
              key={team}
              className="min-w-0 flex-1 overflow-hidden rounded border border-amber-900/50 bg-amber-50/50"
            >
              <h3
                className="m-0 px-2 text-sm/6 font-bold text-white"
                style={{ backgroundColor: TEAMS[team].color }}
              >
                {t(TEAMS[team].name)}
              </h3>
              <ul className="divide-y divide-amber-900/20 text-[13px]">
                {getTeamSlots(team).map((slot) => (
                  <PlayerRow key={slot} info={info} slot={slot} />
                ))}
              </ul>
            </section>
          ))}
        </div>
      ) : (
        <p role="status" className="py-6 text-center font-semibold">
          {error ? translateMessage(error.message) : t('Loading')}
        </p>
      )}
    </PanelDialog>
  );
};

export default RoomInfo;
