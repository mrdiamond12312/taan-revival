import type { TSoulBonus } from '@taan/game';

import { readReply, socket } from '@/services/socket';

export const getMates = () => readReply(socket.emitWithAck('mate:list'));
/** By name. They have to be in the game now. */
export const inviteMate = (name: string) => readReply(socket.emitWithAck('mate:invite', name));
export const removeMate = (id: string) => readReply(socket.emitWithAck('mate:remove', id));
export const setSoulBonus = (bonus: TSoulBonus) =>
  readReply(socket.emitWithAck('mate:bonus', bonus));
