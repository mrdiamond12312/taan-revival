import type { TCharacter } from '@taan/game';

import Portrait from '@/components/Portrait';
import { getUiUrl } from '@/constants/ui-art';
import { place } from '@/helpers/place';

type TTurnPanelProps = { active: TCharacter };

/** Whose turn it is. The time and the button to pass lie on it. */
const TurnPanel: React.FC<TTurnPanelProps> = ({ active }) => {
  return (
    <div style={{ ...place(0, 0, 172, 146), backgroundImage: `url(${getUiUrl('turn-panel')})` }}>
      <strong
        className="truncate bg-no-repeat pl-3 text-sm leading-[17px]"
        style={{
          ...place(0, 1, 172, 18),
          backgroundImage: `url(${getUiUrl(active.team === 1 ? 'turn-red' : 'turn-blue')})`,
        }}
      >
        {active.name}
      </strong>
      <Portrait
        playerId={active.id}
        outfit={active.outfit}
        dyes={active.dyes}
        sex={active.sex}
        x={55}
        y={140}
      />
    </div>
  );
};

export default TurnPanel;
