import GameScreen from '@/components/GameScreen';
import { t } from '@/helpers/translate';

/** The original's, for when nothing else can be shown yet. */
const LoadingScreen: React.FC = () => {
  return (
    <GameScreen art="bg-loading">
      <p role="status" className="sr-only">
        {t('Loading')}
      </p>
    </GameScreen>
  );
};

export default LoadingScreen;
