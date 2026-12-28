import { PATH } from '@/constants/path';
import type { TSession } from '@/services/session/services';

/** The only page that fits where the player is. */
export const getSessionPath = ({ room, match }: TSession) => {
  if (match) return PATH.MATCH;
  return room ? PATH.ROOM : PATH.LOBBY;
};
