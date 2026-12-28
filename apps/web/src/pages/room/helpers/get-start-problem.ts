import type { TRoom } from '@taan/game';

import { type TText } from '@/helpers/translate';

/** Why the host cannot start yet, or undefined. The server checks it again. */
export const getStartProblem = ({ mode, players, hostId }: TRoom): TText | undefined => {
  const hasBothTeams = new Set(players.map(({ team }) => team)).size === 2;
  if (mode !== 'mission' && !hasBothTeams) return 'Both teams need a player';
  if (players.some(({ id, isReady }) => id !== hostId && !isReady)) {
    return 'Waiting for everyone to be ready';
  }
  return undefined;
};
