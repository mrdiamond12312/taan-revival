import { chooseBotTurn, TMatchAction } from '@taan/game';

import type { TBotQuestion } from '@/modules/match/services/bot-brain.service';

/** Its whole turn, by the deadline. Time it spent waiting for the bots of other rooms is gone. */
export const thinkInTime = ({
  state,
  terrain,
  bot: { level, trait, lastShot },
  deadline,
}: Omit<TBotQuestion, 'id'>): TMatchAction[] => {
  const from = Date.now();
  const getTimeSpent = () => (Date.now() - from) / Math.max(1, deadline - from);
  const isLate = from >= deadline;
  return chooseBotTurn(state, terrain, level, Math.random, trait, lastShot, () =>
    isLate ? 1 : getTimeSpent(),
  );
};
