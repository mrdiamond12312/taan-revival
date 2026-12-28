import {
  CHARACTER_NAME,
  LETTER_KINDS,
  MAX_LETTER_TEXT,
  MAX_LETTER_TITLE,
  POSTAGE,
  type TLetterKind,
} from '@taan/game';
import { type SyntheticEvent, useId, useState } from 'react';

import GameButton from '@/components/GameButton';
import GameDialog from '@/components/GameDialog';
import { getUiUrl } from '@/constants/ui-art';
import { place } from '@/helpers/place';
import { t } from '@/helpers/translate';
import { useFriends } from '@/services/friends/services';
import { useSendLetter } from '@/services/mail/services';

const KINDS: Record<TLetterKind, { label: string; left: number; paper?: [string, number] }> = {
  normal: { label: t('Plain letter'), left: 116 },
  love: { label: t('Love letter'), left: 185, paper: ['mail-paper-love', 42] },
  battle: { label: t('Challenge'), left: 254, paper: ['mail-paper-battle', 43] },
};
const FIELD = 'bg-transparent px-1 outline-none focus-visible:bg-white/50';

type TWriteLetterProps = { to: string; onClose: () => void };

const WriteLetter: React.FC<TWriteLetterProps> = ({ to: initialTo, onClose }) => {
  const { data } = useFriends();
  const { mutate: send, isPending } = useSendLetter();
  const friendsId = useId();
  const [kind, setKind] = useState<TLetterKind>('normal');
  const [to, setTo] = useState(initialTo);
  const [title, setTitle] = useState('');
  const [text, setText] = useState('');
  const { paper } = KINDS[kind];
  const canSend = CHARACTER_NAME.test(to.trim()) && title.trim() !== '' && text.trim() !== '';
  const submit = (event: SyntheticEvent) => {
    event.preventDefault();
    if (canSend) send({ to: to.trim(), kind, title, text }, { onSuccess: onClose });
  };
  return (
    <GameDialog
      art="dialog-mail-write"
      label={t('Write a letter')}
      width={431}
      height={616}
      onClose={onClose}
    >
      <form className="font-readable text-[13px]" onSubmit={submit}>
        {LETTER_KINDS.map((choice) => (
          <GameButton
            key={choice}
            art={`mail-${choice}`}
            label={KINDS[choice].label}
            aria-pressed={choice === kind}
            style={place(KINDS[choice].left, 70)}
            onClick={() => {
              setKind(choice);
            }}
          />
        ))}
        <input
          aria-label={t('To')}
          // The original's list of friends to choose from.
          list={friendsId}
          autoComplete="off"
          maxLength={12}
          value={to}
          className={FIELD}
          style={place(101, 141, 285, 23)}
          onChange={(event) => {
            setTo(event.target.value);
          }}
        />
        <datalist id={friendsId}>
          {data?.friends.map(({ id, name }) => (
            <option key={id} value={name} />
          ))}
        </datalist>
        <input
          aria-label={t('Subject')}
          autoComplete="off"
          maxLength={MAX_LETTER_TITLE}
          value={title}
          className={FIELD}
          style={place(101, 167, 285, 23)}
          onChange={(event) => {
            setTitle(event.target.value);
          }}
        />
        {paper && <img src={getUiUrl(paper[0])} alt="" style={place(paper[1], 200)} />}
        <textarea
          aria-label={t('Text')}
          maxLength={MAX_LETTER_TEXT}
          value={text}
          className="resize-none bg-transparent px-0.5 text-[13px]/[18px] outline-none"
          style={place(58, 212, 320, 306)}
          onChange={(event) => {
            setText(event.target.value);
          }}
        />
        <span className="font-semibold" style={place(46, 560)}>
          {t('Postage: {count} gold', { count: POSTAGE[kind] })}
        </span>
        <GameButton
          type="submit"
          art="mail-send"
          label={t('Send')}
          disabled={!canSend || isPending}
          style={place(224, 551)}
        />
        <GameButton
          art="mail-delete"
          label={t('Cancel')}
          style={place(328, 552)}
          onClick={onClose}
        />
      </form>
    </GameDialog>
  );
};

export default WriteLetter;
