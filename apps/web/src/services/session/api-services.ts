import type { TProposal } from '@taan/game';

import { readReply, socket } from '@/services/socket';

export const resumeSession = () => readReply(socket.emitWithAck('session:resume'));

export const answerProposal = (body: Pick<TProposal, 'kind' | 'id'> & { isAccepted: boolean }) =>
  readReply(socket.emitWithAck('proposal:answer', body));
