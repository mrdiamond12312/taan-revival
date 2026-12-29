import {
  BOT_LEVELS,
  getTeamSlots,
  type TBotLevel,
  type TRoom,
  type TRoomUpdate,
  type TTeam,
} from '@taan/game';

import { TEAMS } from '@/constants/team';
import { getUiUrl } from '@/constants/ui-art';
import { place } from '@/helpers/place';
import { t } from '@/helpers/translate';
import PlayerSlot from '@/pages/room/components/PlayerSlot';
import { useAddFriend, useFriends } from '@/services/friends/services';

/** Where the slots of each team are: two rows of two. Blue is on the left. */
const SLOT_COLUMNS = { 1: [539, 753], 2: [66, 279] } as const;
const SLOT_ROWS = [78, 282] as const;

const getSlotPlace = (slot: number) => {
  const [team, index] = slot < 4 ? ([1, slot] as const) : ([2, slot - 4] as const);
  return { left: SLOT_COLUMNS[team][index % 2] ?? 0, top: SLOT_ROWS[Math.floor(index / 2)] ?? 0 };
};

const getNextLevel = (level?: TBotLevel): TBotLevel =>
  BOT_LEVELS[(BOT_LEVELS.findIndex((known) => known === level) + 1) % BOT_LEVELS.length] ?? 'easy';

type TTeamSlotsProps = {
  team: TTeam;
  room: TRoom;
  playerId: string;
  isDisabled: boolean;
  onChange: (change: TRoomUpdate) => void;
  onChooseWeapon: (botId: string) => void;
  onChooseTrait: (botId: string) => void;
  onInfo: (playerId: string) => void;
};

/** The places of a team. The host closes and opens the empty ones, and puts bots there. */
const TeamSlots: React.FC<TTeamSlotsProps> = ({
  team,
  room,
  playerId,
  isDisabled,
  onChange,
  onChooseWeapon,
  onChooseTrait,
  onInfo,
}) => {
  const friends = useFriends().data?.friends;
  const addFriend = useAddFriend();
  const isHost = room.hostId === playerId;
  const isMission = room.mode === 'mission';
  // Scarecrows have that side.
  if (isMission && team === 1) return null;
  const slots = getTeamSlots(team).map((slot) => {
    const isClosed = room.closedSlots.includes(slot);
    return {
      slot,
      isClosed,
      player: room.players.find((player) => player.slot === slot),
      ...getSlotPlace(slot),
    };
  });
  return (
    <ul aria-label={t(TEAMS[team].name)}>
      {slots.map(({ slot, isClosed, player, left, top }) =>
        player ? (
          <PlayerSlot
            key={player.id}
            player={player}
            isHost={player.id === room.hostId}
            left={left}
            top={top}
            onLevel={
              isHost && player.botLevel
                ? () => {
                    onChange({ setBot: { id: player.id, level: getNextLevel(player.botLevel) } });
                  }
                : undefined
            }
            onGear={
              isHost && player.botLevel
                ? (gear) => {
                    onChange({ setBot: { id: player.id, ...gear } });
                  }
                : undefined
            }
            onWeapon={
              isHost && player.botLevel
                ? () => {
                    onChooseWeapon(player.id);
                  }
                : undefined
            }
            onTrait={
              isHost && player.botLevel
                ? () => {
                    onChooseTrait(player.id);
                  }
                : undefined
            }
            onInfo={
              player.botLevel
                ? undefined
                : () => {
                    onInfo(player.id);
                  }
            }
            onAddFriend={
              // Not before it is known who is a friend already.
              friends &&
              !player.botLevel &&
              player.id !== playerId &&
              !friends.some(({ id }) => id === player.id)
                ? () => {
                    addFriend.mutate(player.name);
                  }
                : undefined
            }
            onKick={
              isHost && player.id !== playerId
                ? () => {
                    onChange({ kick: player.id });
                  }
                : undefined
            }
          />
        ) : (
          <li key={slot}>
            {isClosed && <img src={getUiUrl('slot-closed')} alt="" style={place(left, top)} />}
            {isHost && (
              <button
                type="button"
                aria-label={t(isClosed ? 'Open this place' : 'Close this place')}
                title={t(isClosed ? 'Open this place' : 'Close this place')}
                disabled={isDisabled}
                data-sound="draw"
                className="cursor-pointer rounded hover:bg-white/15"
                style={place(left, top, 206, 197)}
                onClick={() => {
                  onChange({ toggleSlot: slot });
                }}
              />
            )}
            {isHost && !isMission && !isClosed && (
              <button
                type="button"
                disabled={isDisabled}
                className="cursor-pointer rounded border border-amber-950/60 bg-amber-100 font-bold text-amber-950 hover:bg-white"
                style={place(left + 63, top + 150, 80, 26)}
                onClick={() => {
                  onChange({ addBot: slot });
                }}
              >
                + Bot
              </button>
            )}
          </li>
        ),
      )}
    </ul>
  );
};

export default TeamSlots;
