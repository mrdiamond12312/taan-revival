import type { TResultCard } from '@taan/game';

import Digits from '@/components/Digits';
import { getUiUrl } from '@/constants/ui-art';
import { place } from '@/helpers/place';
import { getCardArt } from '@/pages/match/components/MatchBoard/components/MatchResult/helpers/get-card-art';

type TTurnedCardProps = { card: TResultCard; isMine: boolean; style: React.CSSProperties };

/** The width of the card without its shadow. */
const WIDTH = 107;

const centered = (top: number) => ({
  ...place(0, top, WIDTH),
  display: 'grid',
  placeItems: 'center',
});

/** Turns as soon as it is there. */
const TurnedCard: React.FC<TTurnedCardProps> = ({ card, isMine, style }) => {
  const { name, exp, gold } = card;
  const kind = gold > 0 ? 'gold' : 'exp';
  return (
    <div style={style}>
      <p className="m-0 truncate text-center text-xs text-black" style={place(0, -19, WIDTH)}>
        {name}
      </p>
      <div className="card-front" style={{ backgroundImage: `url(${getUiUrl('result-card')})` }}>
        <span style={centered(14)}>
          <img src={getUiUrl(`result-card-title-${kind}`)} alt={kind === 'gold' ? 'Gold' : 'Exp'} />
        </span>
        <span style={centered(48)}>
          <Digits art="result-card" value={gold || exp} />
        </span>
        <span style={centered(75)}>
          <img src={getUiUrl(getCardArt(card))} alt="" className="max-w-none" />
        </span>
        {isMine && <img src={getUiUrl('result-card-mine')} alt="" style={place(0, 0)} />}
      </div>
      <div
        aria-hidden
        className="card-turning"
        style={{ backgroundImage: `url(${getUiUrl('result-card-turning')})` }}
      />
    </div>
  );
};

export default TurnedCard;
