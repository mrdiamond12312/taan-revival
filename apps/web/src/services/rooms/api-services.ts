import type { TRoomCreation, TRoomUpdate } from '@taan/game';

import { readReply, socket } from '@/services/socket';

export const getRooms = () => readReply(socket.emitWithAck('room:list'));

export const getRoomInfo = (roomId: string) =>
  readReply(socket.emitWithAck('room:info', { roomId }));

export const createRoom = (body: TRoomCreation) =>
  readReply(socket.emitWithAck('room:create', body));

export const joinRoom = (roomId: string) => readReply(socket.emitWithAck('room:join', { roomId }));

export const leaveRoom = () => readReply(socket.emitWithAck('room:leave'));

export const updateRoom = (body: TRoomUpdate) => readReply(socket.emitWithAck('room:update', body));

/** By id, of someone in the lobby. */
export const invite = (id: string) => readReply(socket.emitWithAck('room:invite', id));

export const startMatch = () => readReply(socket.emitWithAck('room:start'));
