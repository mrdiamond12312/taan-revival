import type { TFriend } from '@taan/game';

import IconButton from '@/components/IconButton';
import LevelBadge from '@/components/LevelBadge';
import { PLACES } from '@/constants/places';
import { place } from '@/helpers/place';
import { t } from '@/helpers/translate';

type TMemberRowProps = {
  player: TFriend;
  /** Left out where there is no chat to write in, and for the player's own row. */
  onWhisper?: (() => void) | undefined;
  onInfo: () => void;
  /** What else can be done with them. */
  children?: React.ReactNode;
};

/** Someone in a list of the messenger. Grey and without a badge while they are away, as there. */
const MemberRow: React.FC<TMemberRowProps> = ({ player, onWhisper, onInfo, children }) => {
  const isHere = player.place !== 'offline';
  return (
    <li className="relative flex h-6.5 items-center gap-1 border-b border-white/30 pr-1 pl-11 hover:bg-white/10">
      {isHere && <LevelBadge level={player.level} style={place(2, -8)} />}
      <span className={`relative min-w-0 flex-1 truncate ${isHere ? '' : 'text-white/50'}`}>
        {player.name}
        {isHere && ` (${PLACES[player.place]})`}
      </span>
      {onWhisper && (
        <IconButton
          icon="talk"
          label={t('Whisper to {name}', { name: player.name })}
          disabled={!isHere}
          onClick={onWhisper}
        />
      )}
      <IconButton icon="info" label={t('View info')} onClick={onInfo} />
      {children}
    </li>
  );
};

export default MemberRow;
