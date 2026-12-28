import { skipToken, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { sendChat } from '@/services/chat/api-services';
import {
  CHAT_KEY,
  isHeardIn,
  type TChatLine,
  type TWhisper,
  WHISPER_KEY,
} from '@/services/chat/lines';
import { useSession } from '@/services/session/services';

/** What was said where this player is now: in the room, or in the lobby. And all whispers. */
export const useChat = (): TChatLine[] => {
  const roomId = useSession().data?.room?.id ?? null;
  const { data = [] } = useQuery<TChatLine[]>({ queryKey: CHAT_KEY, queryFn: skipToken });
  return data.filter((line) => isHeardIn(line, roomId));
};

/** The server sends it back to everyone there, the sender included. */
export const useSendChat = () => useMutation({ mutationFn: sendChat });

/** Whether the chat line whispers now, and to whom. */
export const useWhisper = () => {
  const queryClient = useQueryClient();
  const { data: whisper } = useQuery<TWhisper>({ queryKey: WHISPER_KEY, queryFn: skipToken });
  return {
    whisper,
    startWhisper: (to: string | undefined) => {
      queryClient.setQueryData<TWhisper>(WHISPER_KEY, { isOn: true, to, startedAt: Date.now() });
    },
    stopWhisper: () => {
      queryClient.setQueryData<TWhisper>(WHISPER_KEY, (last) => last && { ...last, isOn: false });
    },
  };
};
