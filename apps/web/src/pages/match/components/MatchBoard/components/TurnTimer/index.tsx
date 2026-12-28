import Digits from '@/components/Digits';
import { t } from '@/helpers/translate';
import { useSecondsLeft } from '@/pages/match/components/MatchBoard/components/TurnTimer/hooks/useSecondsLeft';

type TTurnTimerProps = { endsAt: number; stoppedAt?: number };

const HURRY_SECONDS = 5;

const TurnTimer: React.FC<TTurnTimerProps> = ({ endsAt, stoppedAt }) => {
  const secondsLeft = useSecondsLeft(endsAt, stoppedAt);
  return (
    <span role="timer" aria-label={t('Seconds left in this turn')}>
      <Digits art={secondsLeft <= HURRY_SECONDS ? 'time-red' : 'time-blue'} value={secondsLeft} />
    </span>
  );
};

export default TurnTimer;
