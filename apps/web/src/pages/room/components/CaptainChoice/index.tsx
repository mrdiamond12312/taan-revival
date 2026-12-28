import type { TRoomPlayer, TTeam } from '@taan/game';

import GameButton from '@/components/GameButton';
import GameDialog from '@/components/GameDialog';
import { getUiUrl } from '@/constants/ui-art';
import { place } from '@/helpers/place';
import { t } from '@/helpers/translate';

type TCaptainChoiceProps = {
  team: TTeam;
  players: TRoomPlayer[];
  volunteers: string[];
  playerId: string;
  isDisabled: boolean;
  onChange: (isVolunteer: boolean) => void;
};

const ROW = { top: 61, step: 54 };

/** Before a match with captains: who of one's team wants to be it. The server ends it. */
const CaptainChoice: React.FC<TCaptainChoiceProps> = ({
  team,
  players,
  volunteers,
  playerId,
  isDisabled,
  onChange,
}) => {
  const isVolunteer = volunteers.includes(playerId);
  return (
    <GameDialog
      art="dialog-captains"
      label={t('Who will be the captain?')}
      width={400}
      height={400}
      // Nobody can close it: the match begins when it ends.
      onClose={() => undefined}
    >
      <ul>
        {players
          .filter((player) => player.team === team)
          .map(({ id, name }, index) => {
            const asks = volunteers.includes(id);
            const top = ROW.top + index * ROW.step;
            return (
              <li key={id}>
                <span className="truncate font-bold" style={place(62, top + 13, 176)}>
                  {name}
                </span>
                <img
                  src={getUiUrl(
                    asks ? `volunteer-${team === 1 ? 'red' : 'blue'}` : 'volunteer-none',
                  )}
                  alt={t(asks ? '{name} wants to be the captain' : '{name} did not volunteer', {
                    name,
                  })}
                  style={place(256, top)}
                />
              </li>
            );
          })}
      </ul>
      <GameButton
        art={isVolunteer ? 'withdraw' : 'volunteer'}
        label={t(isVolunteer ? 'Do not volunteer' : 'Volunteer')}
        disabled={isDisabled}
        style={place(146, 335)}
        onClick={() => {
          onChange(!isVolunteer);
        }}
      />
    </GameDialog>
  );
};

export default CaptainChoice;
