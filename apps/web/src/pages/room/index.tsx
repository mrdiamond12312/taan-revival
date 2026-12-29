import { getFreeSlots, getRoomCapacity } from '@taan/game';

import ChatBox from '@/components/ChatBox';
import GameButton from '@/components/GameButton';
import GameMenu from '@/components/GameMenu';
import GameScreen from '@/components/GameScreen';
import LoadingScreen from '@/components/LoadingScreen';
import MapPicture from '@/components/MapPicture';
import PlayerInfo from '@/components/PlayerInfo';
import WeaponDialog from '@/components/WeaponDialog';
import { MODE_LABELS } from '@/constants/modes';
import { getUiUrl } from '@/constants/ui-art';
import { place } from '@/helpers/place';
import { t } from '@/helpers/translate';
import BotTraitDialog from '@/pages/room/components/BotTraitDialog';
import CaptainChoice from '@/pages/room/components/CaptainChoice';
import InviteDialog from '@/pages/room/components/InviteDialog';
import MissionPoster from '@/pages/room/components/MissionPoster';
import RoomOptions from '@/pages/room/components/RoomOptions';
import TeamSlots from '@/pages/room/components/TeamSlots';
import { getStartProblem } from '@/pages/room/helpers/get-start-problem';
import { useRoom } from '@/pages/room/hooks/useRoom';

const Room: React.FC = () => {
  const {
    room,
    me,
    armed,
    shaped,
    isUpdating,
    changeTeam,
    setReady,
    change,
    isLeaving,
    leave,
    isStarting,
    start,
    dialog,
    setDialog,
  } = useRoom();
  if (!room || !me) return <LoadingScreen />;

  const isHost = room.hostId === me.id;
  const isMission = room.mode === 'mission';
  const startProblem = getStartProblem(room);
  const closeDialog = () => {
    setDialog(undefined);
  };

  return (
    <GameScreen art="bg-room">
      <h1 className="truncate font-bold" style={place(508, 27, 270)}>
        {room.name}
      </h1>
      {([1, 2] as const).map((team) => (
        <TeamSlots
          key={team}
          team={team}
          room={room}
          playerId={me.id}
          isDisabled={isUpdating}
          onChange={change}
          onChooseWeapon={(botId) => {
            setDialog({ weaponOf: botId });
          }}
          onChooseTrait={(traitOf) => {
            setDialog({ traitOf });
          }}
          onInfo={(infoOf) => {
            setDialog({ infoOf });
          }}
        />
      ))}

      {isMission && (
        <MissionPoster
          missionId={room.mapId}
          difficulty={room.difficulty}
          onChange={
            isHost
              ? (difficulty) => {
                  change({ difficulty });
                }
              : undefined
          }
        />
      )}

      <ChatBox
        x={66}
        y={515}
        rows={8}
        inputWidth={526}
        notice={t(startProblem ?? (isHost ? 'Everyone is ready' : 'Waiting for the host to start'))}
      />

      <GameButton
        art="invite"
        label={t('Invite players')}
        disabled={room.players.length >= getRoomCapacity(room)}
        style={place(645, 636)}
        onClick={() => {
          setDialog('invite');
        }}
      />

      <section aria-label={t('Map')} style={place(738, 514, 222, 88)}>
        <MapPicture mapId={room.mapId} kind="picture" />
        <span className="rounded-br bg-white/70 px-1" style={place(0, 0, 112, 25)}>
          <MapPicture mapId={room.mapId} kind="name" />
        </span>
        <img
          src={getUiUrl(`mode-${isMission ? 'item' : room.mode}-small`)}
          alt={t(MODE_LABELS[room.mode])}
          style={place(4, 57)}
        />
        <span
          title={t('Turn time')}
          className="rounded bg-white/70 px-1 text-xs font-bold"
          style={place(76, 64)}
        >
          {t('{count} s', { count: room.turnTime / 1000 })}
        </span>
      </section>
      {isHost && (
        <GameButton
          art="options"
          label={t(isMission ? 'Choose the mission' : 'Change the map and mode')}
          disabled={isUpdating}
          style={place(904, 546)}
          onClick={() => {
            setDialog('options');
          }}
        />
      )}

      <GameButton
        art="select-weapon"
        label={t('Choose a weapon')}
        style={place(762, 622)}
        onClick={() => {
          setDialog({ weaponOf: me.id });
        }}
      />
      <GameButton
        art="change-team"
        label={t('Change team')}
        data-sound="team"
        disabled={isUpdating || isMission || !getFreeSlots(room, me.team === 1 ? 2 : 1).length}
        style={place(828, 622)}
        onClick={changeTeam}
      />
      {isHost && (
        <GameButton
          art="start"
          label={t('Start the match')}
          disabled={startProblem !== undefined || isStarting}
          style={place(900, 616)}
          onClick={start}
        />
      )}
      {!isHost && (
        <GameButton
          art={me.isReady ? 'cancel-ready' : 'ready'}
          label={t(me.isReady ? 'Not ready' : 'Ready')}
          disabled={isUpdating}
          style={place(892, 616)}
          onClick={() => {
            setReady(!me.isReady);
          }}
        />
      )}

      <GameMenu
        exitArt="menu-back"
        exitLabel={t('Leave the room')}
        isExiting={isLeaving}
        onExit={leave}
      />
      {room.volunteers && (
        <CaptainChoice
          team={me.team}
          players={room.players}
          volunteers={room.volunteers}
          playerId={me.id}
          isDisabled={isUpdating}
          onChange={(isVolunteer) => {
            change({ isVolunteer });
          }}
        />
      )}
      {dialog === 'invite' && <InviteDialog onClose={closeDialog} />}
      {dialog === 'options' && isHost && (
        <RoomOptions room={room} onSelect={change} onClose={closeDialog} />
      )}
      {typeof dialog === 'object' && 'infoOf' in dialog && (
        <PlayerInfo playerId={dialog.infoOf} onClose={closeDialog} />
      )}
      {shaped && isHost && (
        <BotTraitDialog
          name={shaped.name}
          trait={shaped.botTrait}
          onSelect={(trait) => {
            change({ setBot: { id: shaped.id, trait } });
          }}
          onClose={closeDialog}
        />
      )}
      {armed && (armed.id === me.id || isHost) && (
        <WeaponDialog
          weaponId={armed.weaponId}
          onSelect={(weaponId) => {
            change(armed.id === me.id ? { weaponId } : { setBot: { id: armed.id, weaponId } });
          }}
          onClose={closeDialog}
        />
      )}
    </GameScreen>
  );
};

export default Room;
