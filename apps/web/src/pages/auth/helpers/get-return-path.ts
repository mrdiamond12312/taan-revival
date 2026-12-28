import { PATH } from '@/constants/path';

/** The page that sent the visitor to the login page. */
export const getReturnPath = (state: unknown): string =>
  typeof state === 'object' && state !== null && 'from' in state && typeof state.from === 'string'
    ? state.from
    : PATH.LOBBY;
