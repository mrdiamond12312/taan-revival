import type { TClientMessages, TReply, TServerMessages } from '@taan/game';
import { io, type Socket } from 'socket.io-client';

import { t, translateMessage } from '@/helpers/translate';

/** On the session cookie, so connect it only while signed in. */
export const socket: Socket<TServerMessages, TClientMessages> = io({
  autoConnect: false,
  ackTimeout: 5000,
  // Not first over HTTP and then moved: that takes several requests more. It stays as a way out.
  transports: ['websocket', 'polling'],
  tryAllTransports: true,
});

/** Waits for the acknowledgement and turns a refusal, or none in time, into an error. */
export const readReply = async <T>(pending: Promise<TReply<T>>): Promise<T> => {
  const reply = await pending.catch(() => {
    throw new Error(t('The server did not answer. Check your connection.'));
  });
  if (!reply.ok) throw new Error(translateMessage(reply.reason));
  return reply.data;
};
