import { RESULT_CARDS, type TResultCard } from '@taan/game';
import { useEffect, useRef } from 'react';

import Digits from '@/components/Digits';
import GameButton from '@/components/GameButton';
import { getUiUrl } from '@/constants/ui-art';
import { place } from '@/helpers/place';
import { getSettings, getSoundVolume } from '@/helpers/settings';
import { t } from '@/helpers/translate';
import TurnedCard from '@/pages/match/components/MatchBoard/components/MatchResult/components/TurnedCard';
import { useSecondsLeft } from '@/pages/match/components/MatchBoard/components/TurnTimer/hooks/useSecondsLeft';
import { getSoundUrl } from '@/services/art/api-services';
import { usePickCard } from '@/services/match/services';

type TResultCardsProps = { cards: TResultCard[]; endsAt: number; playerId: string };

/* From a video of the original. */
const FIRST = { left: 60, top: 136 };
const STEP = 115;

/** Each player turns one over, and sees those of the others. */
const ResultCards: React.FC<TResultCardsProps> = ({ cards, endsAt, playerId }) => {
  const { mutate: pick, isPending } = usePickCard();
  const secondsLeft = useSecondsLeft(endsAt);
  const isDone = secondsLeft === 0 || cards.some((card) => card.playerId === playerId);

  // Loaded before the first card is turned, or that one would be heard late.
  const audioRef = useRef<HTMLAudioElement>(undefined);
  useEffect(() => {
    audioRef.current = new Audio(getSoundUrl('card-select.ogg'));
  }, []);
  const count = cards.length;
  useEffect(() => {
    const volume = getSoundVolume(getSettings());
    const audio = audioRef.current;
    if (!audio || count === 0 || volume === 0) return;
    audio.volume = volume;
    audio.currentTime = 0;
    audio.play().catch(() => undefined);
  }, [count]);

  return (
    <section aria-label={t('Pick a card')}>
      <img src={getUiUrl('text-pick-card')} alt="" style={place(62, 90)} />
      <span role="timer" style={place(238, 78)}>
        <Digits art="countdown" value={secondsLeft} />
      </span>
      {Array.from({ length: RESULT_CARDS }, (_, index) => {
        const card = cards.find((turned) => turned.card === index);
        const style = place(FIRST.left + index * STEP, FIRST.top);
        return card ? (
          <TurnedCard key={index} card={card} isMine={card.playerId === playerId} style={style} />
        ) : (
          <GameButton
            key={index}
            art="result-card"
            // Heard when it is turned.
            data-sound="none"
            label={t('Turn over card {number}', { number: index + 1 })}
            disabled={isDone || isPending}
            style={style}
            onClick={() => {
              pick(index);
            }}
          />
        );
      })}
    </section>
  );
};

export default ResultCards;
