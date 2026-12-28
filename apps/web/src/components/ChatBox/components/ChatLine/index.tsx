import { t } from '@/helpers/translate';
import type { TChatLine } from '@/services/chat/lines';

type TChatLineProps = {
  /** `partner` is the other one of a whisper. */
  line: TChatLine & { partner: string | undefined };
  myName: string;
  className?: string;
  /** Left out while nothing can be clicked. */
  onWhisper?: ((name: string) => void) | undefined;
};

const ChatLine: React.FC<TChatLineProps> = ({ line, myName, className = '', onWhisper }) => {
  const { name, text, partner, isGuild } = line;
  if (partner === undefined) {
    return (
      // The colour of the original's `small_glow_yellow_guild`.
      <li
        className={`${className} ${isGuild ? 'text-[#fffd35] [text-shadow:0_0_2px_#000,0_0_2px_#000,0_0_2px_#000]' : ''}`}
      >
        <b>
          {isGuild && `[${t('Guild')}] `}
          {name}
        </b>
        : {text}
      </li>
    );
  }
  const speaker = name === myName ? `To ${partner}` : `[${t('Whisper')}] ${name}`;
  return (
    <li className={`${className} text-blue-800`}>
      {onWhisper ? (
        <button
          type="button"
          title={t('Whisper to {name}', { name: partner })}
          className="cursor-pointer font-bold [text-shadow:inherit] hover:underline"
          onClick={() => {
            onWhisper(partner);
          }}
        >
          {speaker}
        </button>
      ) : (
        <b>{speaker}</b>
      )}
      : {text}
    </li>
  );
};

export default ChatLine;
