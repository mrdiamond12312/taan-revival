import { MAX_CHAT_LENGTH } from '@taan/game';
import { useState } from 'react';

import GameButton from '@/components/GameButton';
import GameDialog from '@/components/GameDialog';
import { place } from '@/helpers/place';
import { t } from '@/helpers/translate';
import { useFriends } from '@/services/friends/services';

type TLetterDialogProps = {
  label: string;
  initialText: string;
  isSending: boolean;
  problem: string | null | undefined;
  onSend: (to: string, text: string) => void;
  onClose: () => void;
};

/** To whom something goes, with a few words. "To" is in the picture. */
const LetterDialog: React.FC<TLetterDialogProps> = ({
  label,
  initialText,
  isSending,
  problem,
  onSend,
  onClose,
}) => {
  const friends = useFriends().data?.friends ?? [];
  const [to, setTo] = useState('');
  const [text, setText] = useState(initialText);
  return (
    <GameDialog art="dialog-letter" label={label} width={486} height={506} onClose={onClose}>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (to.trim()) onSend(to.trim(), text.trim());
        }}
      >
        <strong className="text-center text-base" style={place(50, 22, 370)}>
          {label}
        </strong>
        <input
          autoFocus
          required
          aria-label={t('To whom')}
          list="shop-friends"
          maxLength={12}
          autoComplete="off"
          value={to}
          className="bg-transparent px-1 font-readable"
          style={place(131, 61, 268, 21)}
          onChange={({ target }) => {
            setTo(target.value);
          }}
        />
        <datalist id="shop-friends">
          {friends.map(({ id, name }) => (
            <option key={id} value={name} />
          ))}
        </datalist>
        <textarea
          aria-label={t('Message')}
          maxLength={MAX_CHAT_LENGTH}
          value={text}
          className="resize-none bg-transparent px-1 font-readable text-[13px] leading-[18px] outline-none"
          // Its lines are on those of the picture.
          style={place(75, 129, 318, 270)}
          onChange={({ target }) => {
            setText(target.value);
          }}
        />
        <p role="alert" className="font-bold text-red-700" style={place(56, 434, 220)}>
          {problem}
        </p>
        <GameButton
          type="submit"
          art="yes"
          label={t('Send')}
          disabled={isSending || !to.trim()}
          style={place(290, 434)}
        />
        <GameButton art="no" label={t('Cancel')} style={place(344, 434)} onClick={onClose} />
      </form>
    </GameDialog>
  );
};

export default LetterDialog;
