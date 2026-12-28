import type { TNewLetter } from '@taan/game';

import { readReply, socket } from '@/services/socket';

export const getLetters = () => readReply(socket.emitWithAck('mail:list'));
export const sendLetter = (letter: TNewLetter) =>
  readReply(socket.emitWithAck('mail:send', letter));
export const readLetter = (id: number) => readReply(socket.emitWithAck('mail:read', id));
export const deleteLetter = (id: number) => readReply(socket.emitWithAck('mail:delete', id));
