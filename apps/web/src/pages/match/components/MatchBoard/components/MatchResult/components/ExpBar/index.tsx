import { getLevelProgress, MAX_EXP } from '@taan/game';

import Digits from '@/components/Digits';
import { getUiUrl } from '@/constants/ui-art';
import { place } from '@/helpers/place';

const SIZE = { width: 97, height: 26 };
const GAUGE = { width: 93, height: 22 };

/** `had` is the experience before the match, which bots have none of. */
type TExpBarProps = { had?: number; change: number };

/** How far into the level someone was, and what the match changed about it. */
const ExpBar: React.FC<TExpBarProps> = ({ had, change }) => {
  const before = getLevelProgress(had ?? 0);
  const after = getLevelProgress(Math.min(MAX_EXP, Math.max(0, (had ?? 0) + change)));
  // The bar is of the level before: another one fills or empties it.
  const end = after.level === before.level ? after.progress : Number(change > 0);
  const gauges = [
    change < 0 ? (['lost', before.progress] as const) : (['won', end] as const),
    ['had', Math.min(before.progress, end)] as const,
  ];
  return (
    <span className="relative flex items-center justify-center" style={SIZE}>
      <img src={getUiUrl('result-exp-panel')} alt="" style={place(0, 0)} />
      {had !== undefined &&
        gauges.map(([kind, share]) => (
          <span
            key={kind}
            aria-hidden
            style={{
              ...place(2, 2, Math.round(GAUGE.width * share), GAUGE.height),
              backgroundImage: `url(${getUiUrl(`result-exp-${kind}`)})`,
            }}
          />
        ))}
      <img src={getUiUrl('result-exp-shine')} alt="" style={place(2, 2)} />
      <span className="relative inline-flex">
        <Digits art="result-exp" value={change < 0 ? change : `+${change}`} />
      </span>
    </span>
  );
};

export default ExpBar;
