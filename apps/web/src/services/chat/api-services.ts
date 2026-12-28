import { readReply, socket } from '@/services/socket';

type TOutgoing = { text: string; to?: string | undefined; isGuild?: boolean };

/** To everyone here, or only to one player or the guild. */
export const sendChat = ({ text, to, isGuild = false }: TOutgoing) => {
  if (isGuild) return readReply(socket.emitWithAck('chat:guild', text));
  return readReply(
    to === undefined
      ? socket.emitWithAck('chat:send', text)
      : socket.emitWithAck('chat:whisper', { to, text }),
  );
};
