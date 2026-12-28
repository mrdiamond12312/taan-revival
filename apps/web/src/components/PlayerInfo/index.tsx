import { getLevel, MEDALS } from '@taan/game';

import GameButton from '@/components/GameButton';
import GameDialog from '@/components/GameDialog';
import GuildBar from '@/components/GuildBar';
import WornItems from '@/components/WornItems';
import { MEDAL_NAMES } from '@/constants/medals';
import { PLACES } from '@/constants/places';
import { place } from '@/helpers/place';
import { t } from '@/helpers/translate';
import { usePlayerInfo } from '@/services/friends/services';

type TPlayerInfoProps = { playerId: string; onClose: () => void };

/** Next to their pictures, in the order of `MEDALS`. */
const MEDAL_LEFT = [159, 250, 341];

/** Someone's level, rank, medals and guild, and what they wear, in the original's window for others. */
const PlayerInfo: React.FC<TPlayerInfoProps> = ({ playerId, onClose }) => {
  const { data: player, error } = usePlayerInfo(playerId);
  const level = getLevel(player?.exp ?? 0);
  return (
    <GameDialog art="dialog-info" label={t('View info')} width={476} height={562} onClose={onClose}>
      {player && (
        <>
          <WornItems
            playerId={player.id}
            name={player.name}
            level={level}
            outfit={player.outfit}
            dyes={player.dyes}
            sex={player.sex}
            jewelry={player.jewelry}
            x={47}
            y={109}
          />
          <span className="text-center" style={place(126, 368, 100)}>
            {level}
          </span>
          {player.guild && (
            <GuildBar art="guild-bar-info" name={player.guild} style={place(43, 87, 370, 20)} />
          )}
          <span className="text-center" style={place(306, 368, 100)}>
            <span className="sr-only">{t('Rank')}: </span>
            {player.rank ?? '-'}
          </span>
          {MEDALS.map((medal, index) => (
            <span key={medal} style={place(MEDAL_LEFT[index] ?? 0, 393)}>
              <span className="sr-only">{t(MEDAL_NAMES[medal])}: </span>X{player.medals[medal]}
            </span>
          ))}
          <span className="text-center" style={place(126, 418, 280)}>
            {PLACES[player.place]}
          </span>
        </>
      )}
      {!player && (
        <p role="status" className="text-center font-bold" style={place(50, 200, 360)}>
          {error?.message ?? t('Loading')}
        </p>
      )}
      <GameButton art="ok" label={t('OK')} style={place(330, 482)} onClick={onClose} />
    </GameDialog>
  );
};

export default PlayerInfo;
