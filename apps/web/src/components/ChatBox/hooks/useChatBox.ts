import { type SyntheticEvent, useEffect, useRef, useState } from 'react';

import { t } from '@/helpers/translate';
import { useProfile } from '@/services/auth/services';
import { getPartner } from '@/services/chat/lines';
import { useChat, useSendChat, useWhisper } from '@/services/chat/services';
import { useGuild } from '@/services/guild/services';

export const useChatBox = () => {
  const myName = useProfile().data?.name ?? '';
  const { mutate: send } = useSendChat();
  const { whisper, startWhisper, stopWhisper } = useWhisper();
  const [text, setText] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const isWhispering = whisper?.isOn ?? false;
  const hasGuild = Boolean(useGuild().data);
  const [isGuildChosen, setIsGuildChosen] = useState(false);
  // Also after leaving it: the server then refuses what everyone would read otherwise.
  const isToGuild = isGuildChosen && !isWhispering;
  const to = whisper?.to;
  const lines = useChat().map((line) => ({
    ...line,
    /** Only in a whisper. */
    partner: line.to === undefined ? undefined : getPartner(line, myName),
  }));

  // Whoever chose someone to whisper to wants to write.
  const startedAt = isWhispering ? whisper?.startedAt : undefined;
  useEffect(() => {
    if (startedAt) inputRef.current?.focus();
  }, [startedAt]);

  return {
    lines,
    myName,
    text,
    setText,
    inputRef,
    isWhispering,
    isToGuild,
    to,
    /** Who reads it now, for the button that changes it. */
    hint: t(
      isWhispering
        ? 'Now you whisper. Click to change.'
        : isToGuild
          ? 'Now your guild reads you. Click to talk to everyone.'
          : 'Now everyone here reads you. Click to whisper.',
    ),
    placeholder: t(isWhispering && !to ? 'Click a player to whisper to' : 'Press Enter to send'),
    startWhisper,
    /** From everyone to a whisper, to the guild if there is one, and back. */
    toggleAudience: () => {
      setIsGuildChosen(isWhispering && hasGuild);
      if (isWhispering) stopWhisper();
      else if (isToGuild) return;
      // On with the last one, or else with whoever whispered last.
      else startWhisper(to ?? lines.findLast(({ partner }) => partner)?.partner);
    },
    submit: (event: SyntheticEvent) => {
      event.preventDefault();
      // Never to everyone what was meant for one.
      if (!text.trim() || (isWhispering && !to)) return;
      setText('');
      send(
        { text, to: isWhispering ? to : undefined, isGuild: isToGuild },
        {
          // Unless the next message is being written already.
          onError: () => {
            setText((current) => current || text);
          },
        },
      );
    },
  };
};
