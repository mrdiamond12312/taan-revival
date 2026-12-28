import { Alert } from 'antd';
import { Navigate, Outlet, useLocation } from 'react-router';

import LoadingScreen from '@/components/LoadingScreen';
import { PATH } from '@/constants/path';
import { t } from '@/helpers/translate';
import { getSessionPath } from '@/layouts/Game/components/Connection/helpers/get-session-path';
import ProposalPrompt from '@/layouts/Game/components/ProposalPrompt';
import RoomInvitation from '@/layouts/Game/components/RoomInvitation';
import { useSession, useSessionSync } from '@/services/session/services';

/** Holds the connection to the game, and keeps the player on the page of their room or match. */
const Connection: React.FC = () => {
  const { problem, reconnect } = useSessionSync();
  const { data: session } = useSession();
  const { pathname } = useLocation();
  const sessionPath = session && getSessionPath(session);
  // The shop is open to anyone who is not playing.
  const canStay =
    pathname === sessionPath || (pathname === PATH.SHOP && sessionPath !== PATH.MATCH);

  return (
    <div className="flex h-full flex-col">
      {problem && (
        <Alert
          banner
          type="warning"
          title={problem}
          action={
            <button type="button" className="word-button" onClick={reconnect}>
              {t('Reconnect now')}
            </button>
          }
        />
      )}
      {session?.invitation && !session.room && <RoomInvitation invitation={session.invitation} />}
      {session?.proposal && !session.match && <ProposalPrompt proposal={session.proposal} />}
      <div className="min-h-0 flex-1 overflow-auto">
        {!sessionPath && !problem && <LoadingScreen />}
        {sessionPath && (canStay ? <Outlet /> : <Navigate replace to={sessionPath} />)}
      </div>
    </div>
  );
};

export default Connection;
