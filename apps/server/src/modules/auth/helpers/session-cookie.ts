export const SESSION_COOKIE = 'session';

/** Shared by HTTP requests and socket handshakes. A JWT needs no decoding. */
export const readSessionToken = (cookieHeader = ''): string =>
  /(?:^|;\s*)session=([^;]+)/.exec(cookieHeader)?.[1] ?? '';
