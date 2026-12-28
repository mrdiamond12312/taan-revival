import { getItemName, type TCharacter } from '@taan/game';

import { translateMessage } from '@/helpers/translate';
import EffectTip from '@/pages/match/components/MatchBoard/components/EffectTip';
import { describeItem } from '@/pages/match/components/MatchBoard/helpers/describe';
import { getItemUrl } from '@/services/art/api-services';

type TBuffIconProps = { itemId: string; shooter: TCharacter };

/** Something the shot of this turn has. */
const BuffIcon: React.FC<TBuffIconProps> = ({ itemId, shooter }) => {
  const name = translateMessage(getItemName(itemId));
  return (
    <EffectTip name={name} lines={describeItem(itemId, shooter)}>
      <img
        src={getItemUrl(itemId)}
        alt={name}
        width={38}
        height={38}
        className="rounded-md border border-white/80"
      />
    </EffectTip>
  );
};

export default BuffIcon;
