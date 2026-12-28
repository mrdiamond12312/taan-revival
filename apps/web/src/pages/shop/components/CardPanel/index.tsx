import type { TBingoCard } from '@taan/game';

import BingoBoard from '@/components/BingoBoard';
import GameButton from '@/components/GameButton';
import { getUiUrl } from '@/constants/ui-art';
import { place } from '@/helpers/place';
import { t } from '@/helpers/translate';

type TCardPanelProps = { card: TBingoCard; onClose: () => void };

/** What a bingo card takes, over the character. The gold and the buttons below stay as they are. */
const CardPanel: React.FC<TCardPanelProps> = ({ card, onClose }) => {
  return (
    <div style={{ ...place(0, 0, 397, 496), backgroundImage: `url(${getUiUrl('shop-bingo')})` }}>
      <strong className="truncate text-center" style={place(58, 26, 280)}>
        {card.name}
      </strong>
      <span className="text-center" style={place(58, 47, 280)}>
        {t('{count} bingo lines to complete it', { count: card.lines })}
      </span>
      <div style={place(53, 79)}>
        <BingoBoard card={card} filled={[]} />
      </div>
      <p className="line-clamp-3 text-xs" title={card.about} style={place(60, 432, 276)}>
        {card.about}
      </p>
      <GameButton art="close" label={t('Close')} style={place(357, 25)} onClick={onClose} />
    </div>
  );
};

export default CardPanel;
