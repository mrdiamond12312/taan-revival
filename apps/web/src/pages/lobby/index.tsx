import { useState } from 'react';

import ChatBox from '@/components/ChatBox';
import GameButton from '@/components/GameButton';
import GameMenu from '@/components/GameMenu';
import GameScreen from '@/components/GameScreen';
import Portrait from '@/components/Portrait';
import RankingDialog from '@/components/RankingDialog';
import { getMapName } from '@/constants/map-names';
import { MODE_LABELS } from '@/constants/modes';
import { getUiUrl } from '@/constants/ui-art';
import { place } from '@/helpers/place';
import { t } from '@/helpers/translate';
import CreateRoom from '@/pages/lobby/components/CreateRoom';
import LobbyPlayers from '@/pages/lobby/components/LobbyPlayers';
import PlayerProgress from '@/pages/lobby/components/PlayerProgress';
import RoomFilter from '@/pages/lobby/components/RoomFilter';
import RoomInfo from '@/pages/lobby/components/RoomInfo';
import RoomRow from '@/pages/lobby/components/RoomRow';
import { useLobby } from '@/pages/lobby/hooks/useLobby';

const Lobby: React.FC = () => {
  const [isRankingOpen, setIsRankingOpen] = useState(false);
  const {
    profile,
    outfit,
    dyes,
    rooms,
    mapIds,
    filters,
    filter,
    notice,
    selected,
    select,
    join,
    shown,
    setShownId,
    firstOpen,
    isJoining,
    creating,
    setCreating,
    areOnlyOpenShown,
    toggleOnlyOpen,
    isLoggingOut,
    logout,
  } = useLobby();

  return (
    <GameScreen art="bg-lobby">
      <h1 className="sr-only">{t('Rooms')}</h1>
      {/* shortcut: there is one channel with one lobby; count them once there are more. */}
      <span style={place(427, 31)}>Channel 1</span>
      <span className="text-2xl/7 font-bold text-white" style={place(815, 286)}>
        - 1
      </span>
      <GameButton
        art="ranking"
        label={t('Ranking')}
        style={place(885, 287)}
        onClick={() => {
          setIsRankingOpen(true);
        }}
      />

      <img src={getUiUrl('header-room-number')} alt="" style={place(64, 68)} />
      <RoomFilter
        art="filter-map"
        label={t('Map')}
        left={366}
        value={filters.mapId}
        options={mapIds.map((mapId) => ({ value: mapId, label: getMapName(mapId) }))}
        onChange={(mapId) => {
          filter({ mapId });
        }}
      />
      <RoomFilter
        art="filter-type"
        label={t('Type')}
        left={482}
        value={filters.type}
        options={[
          { value: 'versus', label: t('Versus') },
          { value: 'mission', label: t('Mission') },
        ]}
        onChange={(type) => {
          filter({ type });
        }}
      />
      <RoomFilter
        art="filter-mode"
        label={t('Mode')}
        left={548}
        value={filters.mode}
        options={(['item', 'notem', 'captain', 'cap-notem'] as const).map((mode) => ({
          value: mode,
          label: t(MODE_LABELS[mode]),
        }))}
        onChange={(mode) => {
          filter({ mode });
        }}
      />
      <img src={getUiUrl('header-user-count')} alt="" style={place(614, 68)} />
      <ul className="game-scroll" style={place(66, 95, 632, 288)}>
        {rooms.map(({ room, number }) => (
          <li key={room.id}>
            <RoomRow
              room={room}
              number={number}
              isSelected={room.id === selected?.id}
              onSelect={() => {
                select(room.id);
              }}
              onJoin={() => {
                join(room);
              }}
              onInfo={() => {
                setShownId(room.id);
              }}
            />
          </li>
        ))}
      </ul>

      <GameButton
        art="quick-join"
        label={t('Join the first open room')}
        disabled={!firstOpen || isJoining}
        style={place(62, 405)}
        onClick={() => {
          join(firstOpen);
        }}
      />
      <GameButton
        art="create-room"
        label={t('Create a room')}
        style={place(388, 415)}
        onClick={() => {
          setCreating('versus');
        }}
      />
      <GameButton
        art="create-mission"
        label={t('Create a room for scarecrow practice')}
        style={place(471, 415)}
        onClick={() => {
          setCreating('mission');
        }}
      />
      <GameButton
        art="join-room"
        label={t('Join the selected room')}
        disabled={!selected || isJoining}
        style={place(552, 414)}
        onClick={() => {
          join(selected);
        }}
      />
      <GameButton
        art="all-wait"
        label={t(areOnlyOpenShown ? 'Show all rooms' : 'Show only open rooms')}
        aria-pressed={areOnlyOpenShown}
        style={place(623, 412)}
        onClick={toggleOnlyOpen}
      />

      <ChatBox x={66} y={506} rows={9} notice={notice} />

      {profile && (
        <>
          <strong className="truncate text-white" style={place(783, 70, 165)}>
            {profile.name}
          </strong>
          <PlayerProgress exp={profile.exp} gold={profile.gold} />
          <Portrait
            playerId={String(profile.id)}
            outfit={outfit}
            dyes={dyes}
            sex={profile.sex}
            x={856}
            y={263}
          />
        </>
      )}

      <LobbyPlayers />

      <GameMenu
        exitArt="menu-exit"
        exitLabel={t('Log out')}
        isExiting={isLoggingOut}
        onExit={logout}
      />
      {isRankingOpen && (
        <RankingDialog
          onClose={() => {
            setIsRankingOpen(false);
          }}
        />
      )}
      {shown && (
        <RoomInfo
          room={shown}
          onClose={() => {
            setShownId(undefined);
          }}
        />
      )}
      {creating && (
        <CreateRoom
          isMission={creating === 'mission'}
          onClose={() => {
            setCreating(undefined);
          }}
        />
      )}
    </GameScreen>
  );
};

export default Lobby;
