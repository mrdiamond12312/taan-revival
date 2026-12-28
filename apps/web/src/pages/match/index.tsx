import { Alert } from 'antd';

import LoadingScreen from '@/components/LoadingScreen';
import { translateMessage } from '@/helpers/translate';
import MatchBoard from '@/pages/match/components/MatchBoard';
import { useMatch } from '@/pages/match/hooks/useMatch';

const Match: React.FC = () => {
  const { playerId, update, players, map, error } = useMatch();

  if (error) return <Alert type="error" showIcon title={translateMessage(error.message)} />;
  if (!playerId || !update || !players || !map) return <LoadingScreen />;

  return (
    <MatchBoard
      key={`${map.id} ${players}`}
      map={map}
      playerId={playerId}
      players={players}
      update={update}
    />
  );
};

export default Match;
