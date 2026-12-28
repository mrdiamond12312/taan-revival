import type { TRankingQuery } from '@taan/game';

import { readReply, socket } from '@/services/socket';

export const getRanking = (query: TRankingQuery) =>
  readReply(socket.emitWithAck('ranking:page', query));
