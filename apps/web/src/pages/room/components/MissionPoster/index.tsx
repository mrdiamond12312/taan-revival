import { DIFFICULTIES, type TDifficulty } from '@taan/game';

import GameButton from '@/components/GameButton';
import MapPicture from '@/components/MapPicture';
import { getUiUrl } from '@/constants/ui-art';
import { place } from '@/helpers/place';
import { t } from '@/helpers/translate';

type TMissionPosterProps = {
  missionId: string;
  difficulty: TDifficulty;
  /** Left out for those who may not change it. */
  onChange?: (difficulty: TDifficulty) => void;
};

/** What the players are up against, on the side of the room where the other team would be. */
const MissionPoster: React.FC<TMissionPosterProps> = ({ missionId, difficulty, onChange }) => {
  const index = DIFFICULTIES.indexOf(difficulty);
  const [easier, harder] = [DIFFICULTIES[index - 1], DIFFICULTIES[index + 1]];
  return (
    <section aria-label={t('Mission')} style={place(524, 59, 461, 442)}>
      <MapPicture mapId={missionId} kind="poster" />
      <div
        style={{
          ...place(120, 363, 195, 37),
          backgroundImage: `url(${getUiUrl('difficulty-panel')})`,
        }}
      />
      <img
        src={getUiUrl(`difficulty-${difficulty}`)}
        alt={t('Difficulty: {level}', { level: t(difficulty) })}
        style={place(181, 371)}
      />
      {onChange && (
        <>
          <GameButton
            art="previous-difficulty"
            label={t('Easier')}
            disabled={!easier}
            style={place(123, 366)}
            onClick={() => {
              if (easier) onChange(easier);
            }}
          />
          <GameButton
            art="next-difficulty"
            label={t('Harder')}
            disabled={!harder}
            style={place(282, 366)}
            onClick={() => {
              if (harder) onChange(harder);
            }}
          />
        </>
      )}
    </section>
  );
};

export default MissionPoster;
