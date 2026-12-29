import { MAX_CHAT_LENGTH } from '@taan/game';
import { useState } from 'react';
import { flushSync } from 'react-dom';

import ChatLine from '@/components/ChatBox/components/ChatLine';
import { useChatBox } from '@/components/ChatBox/hooks/useChatBox';
import { useChatKey } from '@/components/ChatBox/hooks/useChatKey';
import GameButton from '@/components/GameButton';
import { getUiUrl } from '@/constants/ui-art';
import { place } from '@/helpers/place';
import { t } from '@/helpers/translate';

/**
 * New lines lie over the map for a while, and Enter opens the panel to write in. The place of the
 * lines and their time are from recordings of the original; that the panel is there is a guess.
 */
const MatchChat: React.FC = () => {
  const {
    lines,
    myName,
    text,
    setText,
    inputRef,
    isWhispering,
    isToGuild,
    to,
    hint,
    placeholder,
    startWhisper,
    toggleAudience,
    submit,
  } = useChatBox();
  const [isOpen, setIsOpen] = useState(false);
  /** What was said before the match shows only in the open panel. */
  const [lastOldId] = useState(() => lines.at(-1)?.id ?? 0);
  useChatKey(() => {
    // The field has to be there first. Only the key leads into it: a phone would open its keyboard.
    flushSync(() => {
      setIsOpen(true);
    });
    inputRef.current?.focus();
  });

  return (
    <section
      aria-label={t('Chat')}
      className={`font-readable text-[13px]/[15px] text-black ${isOpen ? '' : 'pointer-events-none'}`}
    >
      {/* For screens without an Enter key. */}
      <button
        type="button"
        className="glass-button pointer-events-auto hidden pointer-coarse:block"
        style={place(656, 4, 88, 36)}
        onClick={() => {
          setIsOpen(!isOpen);
        }}
      >
        {t('Chat')}
      </button>
      {isOpen && <img src={getUiUrl('chat-panel')} alt="" style={place(25, 165)} />}
      <div
        // Turned around, it stays at the newest line. Closed, it forgets that someone scrolled up.
        className={`flex flex-col-reverse ${isOpen ? 'chat-scroll' : 'overflow-clip'}`}
        style={isOpen ? place(0, 165, 512, 106) : place(24, 151, 488, 120)}
      >
        <ul
          role="log"
          className="pr-2 pl-[3px] wrap-anywhere [&_b]:font-normal [direction:ltr] [text-shadow:0_0_2px_#fff,0_0_2px_#fff,0_0_2px_#fff]"
        >
          {lines.map((line) => (
            <ChatLine
              key={line.id}
              line={line}
              myName={myName}
              // The time goes on while the panel is open.
              className={`${line.id > lastOldId ? 'animate-chat-line' : 'opacity-0'} ${isOpen ? 'opacity-100!' : ''}`}
              onWhisper={isOpen ? startWhisper : undefined}
            />
          ))}
        </ul>
      </div>
      {isOpen && (
        <form
          className="flex items-center gap-px bg-no-repeat"
          style={{ ...place(0, 272, 596, 19), backgroundImage: `url(${getUiUrl('chat-edit')})` }}
          onSubmit={(event) => {
            submit(event);
            // The keys belong to the match again, unless a whisper still needs someone to read it.
            if (!text.trim() || !isWhispering || to) setIsOpen(false);
          }}
        >
          <GameButton
            art={isWhispering ? 'chat-whisper' : isToGuild ? 'chat-guild' : 'chat-normal'}
            label={hint}
            onClick={toggleAudience}
          />
          {isWhispering && to && (
            <span className="shrink-0 pl-1 font-semibold text-[#9fd4ff]">To {to} :</span>
          )}
          <input
            ref={inputRef}
            aria-label={t('Message')}
            placeholder={placeholder}
            autoComplete="off"
            maxLength={MAX_CHAT_LENGTH}
            value={text}
            className="h-full min-w-0 flex-1 bg-transparent px-1 text-white outline-none placeholder:text-white/60"
            onChange={(event) => {
              setText(event.target.value);
            }}
            onKeyDown={(event) => {
              if (event.key === 'Escape') setIsOpen(false);
            }}
          />
        </form>
      )}
    </section>
  );
};

export default MatchChat;
