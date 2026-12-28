import type { Logger } from '@nestjs/common';
import { WsException } from '@nestjs/websockets';
import type { TReply } from '@taan/game';

/** Turns what a handler returns or throws into the acknowledgement. */
export const replyTo = async <T>(
  logger: Logger,
  handle: () => T | Promise<T>,
): Promise<TReply<T>> => {
  try {
    return { ok: true, data: await handle() };
  } catch (error) {
    if (error instanceof WsException) return { ok: false, reason: error.message };
    logger.error(error);
    return { ok: false, reason: 'Something went wrong' };
  }
};
