import { countKills, findLevel, type TMatchState } from '@taan/game';

import Digits from '@/components/Digits';
import { getUiUrl } from '@/constants/ui-art';
import { place } from '@/helpers/place';
import { t } from '@/helpers/translate';

type TMissionPanelProps = { state: TMatchState; mission: NonNullable<TMatchState['mission']> };

const MissionPanel: React.FC<TMissionPanelProps> = ({ state, mission }) => {
  return (
    <div
      role="group"
      aria-label={t('Mission')}
      style={{
        ...place(839, 177, 184, 124),
        backgroundImage: `url(${getUiUrl('mission-panel')})`,
      }}
    >
      <span role="group" aria-label={t('Level')} style={place(64, 25)}>
        <Digits art="mission-level" value={mission.level} />
      </span>
      <span role="group" aria-label={t('Turn')} style={place(64, 57)}>
        <Digits art="mission-turn" value={mission.turns - mission.turnsLeft + 1} />
        <Digits art="mission-turns" value={`/${mission.turns}`} />
      </span>
      <span role="group" aria-label={t('Defeated')} style={place(64, 90)}>
        <Digits art="mission-kill" value={countKills(state)} />
        <Digits art="mission-goal" value={`/${findLevel(mission)?.goal ?? 0}`} />
      </span>
    </div>
  );
};

export default MissionPanel;
