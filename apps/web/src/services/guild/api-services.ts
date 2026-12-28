import type { TGuildRole } from '@taan/game';

import { readReply, socket } from '@/services/socket';

/** Null without one. */
export const getGuild = () => readReply(socket.emitWithAck('guild:get'));
export const createGuild = (name: string) => readReply(socket.emitWithAck('guild:create', name));
/** By name. They have to be in the game now. */
export const inviteMember = (name: string) => readReply(socket.emitWithAck('guild:invite', name));
export const setNotice = (text: string) => readReply(socket.emitWithAck('guild:notice', text));
export const setRole = (body: { id: string; role: TGuildRole }) =>
  readReply(socket.emitWithAck('guild:role', body));
/** Leaves with the own id. */
export const removeMember = (id: string) => readReply(socket.emitWithAck('guild:remove', id));
