import { readReply, socket } from '@/services/socket';

export const getFriends = () => readReply(socket.emitWithAck('friend:list'));

/** By name. Accepts when they asked first. */
export const addFriend = (name: string) => readReply(socket.emitWithAck('friend:add', name));

/** By id. Refuses a request too. */
export const removeFriend = (id: string) => readReply(socket.emitWithAck('friend:remove', id));

export const getPlayerInfo = (id: string) => readReply(socket.emitWithAck('player:info', id));
