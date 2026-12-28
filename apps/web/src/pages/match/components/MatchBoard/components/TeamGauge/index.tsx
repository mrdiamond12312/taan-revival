import { getGaugeItems, getGaugeProgress, getItemName, MAX_GAUGE } from '@taan/game';

import { getUiUrl } from '@/constants/ui-art';
import { place } from '@/helpers/place';
import { t, translateMessage } from '@/helpers/translate';
import { getItemUrl } from '@/services/art/api-services';

/**
 * Without items, boxes and hits fill this for the whole team. Each time it is full, all of its
 * shots get something better, by themselves. It shows what, as in the original.
 */
const TeamGauge: React.FC<{ value: number }> = ({ value }) => {
  const items = getGaugeItems(value);
  const newest = items.at(-1);
  const names = items.map((id) => translateMessage(getItemName(id))).join(', ');
  return (
    <div style={place(690, 50, 72, 72)}>
      <div
        role="meter"
        aria-label={t('Team gauge')}
        aria-valuemin={0}
        aria-valuemax={MAX_GAUGE}
        aria-valuenow={value}
      >
        <img
          src={getUiUrl('team-gauge')}
          alt=""
          style={{
            ...place(5, 9),
            clipPath: `inset(${100 - getGaugeProgress(value) * 100}% 0 0)`,
          }}
        />
        <img src={getUiUrl('team-gauge-glass')} alt="" style={place(0, 0)} />
      </div>
      {newest && (
        <img src={getItemUrl(newest)} alt={names} title={names} style={place(17, 21, 39, 39)} />
      )}
    </div>
  );
};

export default TeamGauge;
