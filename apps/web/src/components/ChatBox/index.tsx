import { MAX_CHAT_LENGTH } from '@taan/game';

import ChatLine from '@/components/ChatBox/components/ChatLine';
import { useChatBox } from '@/components/ChatBox/hooks/useChatBox';
import { useChatKey } from '@/components/ChatBox/hooks/useChatKey';
import Icon from '@/components/Icon';
import { place } from '@/helpers/place';
import { t } from '@/helpers/translate';

/** The stripes in the original's pictures. */
const ROW_HEIGHT = 15;

type TChatBoxProps = {
  /** The upper left corner of the lines. */
  x: number;
  y: number;
  /** With the bar to scroll. */
  width?: number;
  rows: number;
  inputWidth?: number;
  /** Stays above the messages. */
  notice?: string;
};

/** The chat of the room or the lobby, for the place the original's picture has for it. */
const ChatBox: React.FC<TChatBoxProps> = ({
  x,
  y,
  width = 632,
  rows,
  inputWidth = width - 48,
  notice,
}) => {
  const {
    lines,
    myName,
    text: draft,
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
  useChatKey(() => {
    inputRef.current?.focus();
  });
  const height = rows * ROW_HEIGHT;

  return (
    <section
      aria-label={t('Chat')}
      className="font-readable text-[13px]/[15px]"
      style={place(x, y, width)}
    >
      <div className="flex flex-col" style={{ height }}>
        <p role="status" className="shrink-0 truncate px-2 font-semibold text-red-800">
          {notice && `${t('System')}: ${notice}`}
        </p>
        {/* Turned around, it stays at the newest line unless someone scrolled up. */}
        <div className="flex min-h-0 flex-1 flex-col-reverse game-scroll">
          <ul role="log" className="mb-auto pr-5 pl-2 wrap-anywhere">
            {lines.map((line) => (
              <ChatLine key={line.id} line={line} myName={myName} onWhisper={startWhisper} />
            ))}
          </ul>
        </div>
      </div>
      <form
        className="flex items-center gap-1.5"
        style={place(-2, height + 2, inputWidth + 50, 19)}
        onSubmit={submit}
      >
        <button
          type="button"
          aria-pressed={isWhispering || isToGuild}
          title={hint}
          className="flex h-full min-w-19 shrink-0 cursor-pointer items-center justify-center gap-1 rounded border border-[#8a7a5c] bg-linear-to-b from-[#fffdf2] to-[#ddd3b4] px-1.5 text-xs font-semibold hover:brightness-105 aria-pressed:border-[#2f6f9f] aria-pressed:from-[#cfeaff] aria-pressed:to-[#74bdf0] aria-pressed:text-[#0d3557]"
          onClick={toggleAudience}
        >
          <Icon name={isWhispering ? 'lock' : 'talk'} />
          {t(isWhispering ? 'Whisper' : isToGuild ? 'Guild' : 'Everyone')}
        </button>
        {isWhispering && to && (
          <span className="shrink-0 font-semibold text-blue-800">To {to} :</span>
        )}
        <input
          ref={inputRef}
          aria-label={t('Message')}
          placeholder={placeholder}
          autoComplete="off"
          maxLength={MAX_CHAT_LENGTH}
          value={draft}
          className="h-full min-w-0 flex-1 bg-transparent px-1 outline-none focus-visible:bg-white/50"
          onChange={(event) => {
            setText(event.target.value);
          }}
        />
      </form>
    </section>
  );
};

export default ChatBox;
