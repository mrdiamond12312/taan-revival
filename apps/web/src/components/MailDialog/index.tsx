import type { TLetter, TLetterKind } from '@taan/game';
import { Popconfirm } from 'antd';
import { useState } from 'react';

import GameButton from '@/components/GameButton';
import GameDialog from '@/components/GameDialog';
import WriteLetter from '@/components/MailDialog/components/WriteLetter';
import { getUiUrl } from '@/constants/ui-art';
import { place } from '@/helpers/place';
import { t } from '@/helpers/translate';
import { useDeleteLetter, useLetters, useReadLetter } from '@/services/mail/services';

/** Its lines are where those of the window are. The plain one is part of the window. */
const PAPERS: Record<TLetterKind, { art: string; left: number } | undefined> = {
  normal: undefined,
  love: { art: 'mail-paper-love', left: 419 },
  battle: { art: 'mail-paper-battle', left: 420 },
};

const toDate = (letter: TLetter) =>
  new Date(letter.sentAt).toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' });

/** The letters someone got, the newest first, and the one they read. */
const MailDialog: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const { data: letters, error } = useLetters();
  const { mutate: markRead } = useReadLetter();
  const deleteLetter = useDeleteLetter();
  const [shownId, setShownId] = useState<number>();
  /** Whom the letter being written is for, empty until someone is chosen. */
  const [writingTo, setWritingTo] = useState<string>();
  const shown = letters?.find(({ id }) => id === shownId);
  const paper = shown && PAPERS[shown.kind];
  return (
    <GameDialog art="dialog-mail" label={t('Mail')} width={826} height={612} onClose={onClose}>
      <GameButton
        art="mail-write"
        label={t('Write a letter')}
        style={place(312, 65)}
        onClick={() => {
          setWritingTo('');
        }}
      />
      <ul className="game-scroll font-readable text-[13px]/4" style={place(60, 110, 317, 390)}>
        {letters?.map((letter) => (
          <li key={letter.id} className="h-[49px]">
            <button
              type="button"
              aria-pressed={letter.id === shownId}
              className="relative block h-[46px] w-[295px] cursor-pointer text-left hover:brightness-105"
              style={{
                backgroundImage: `url(${getUiUrl(letter.id === shownId ? 'mail-row-selected' : 'mail-row')})`,
              }}
              onClick={() => {
                setShownId(letter.id);
                if (!letter.isRead) markRead(letter.id);
              }}
            >
              <img
                src={getUiUrl(`mail-icon-${letter.kind}`)}
                alt=""
                className={letter.isRead ? 'opacity-45' : ''}
                style={place(4, 9)}
              />
              <span
                className={`truncate ${letter.isRead ? '' : 'font-bold'}`}
                style={place(52, 6, 236)}
              >
                {letter.title}
                {!letter.isRead && <span className="sr-only"> ({t('New')})</span>}
              </span>
              <span className="truncate text-xs/4" style={place(52, 24, 120)}>
                {letter.from}
              </span>
              <span className="text-right text-xs/4" style={place(172, 24, 116)}>
                {toDate(letter)}
              </span>
            </button>
          </li>
        ))}
        {!letters?.length && (
          <li className="px-4 py-6 text-center">
            {error?.message ?? t(letters ? 'No letters yet' : 'Loading')}
          </li>
        )}
      </ul>
      {shown && (
        <article className="font-readable text-[13px]/[18px]">
          <strong className="truncate" style={place(484, 63, 205)}>
            {shown.from}
          </strong>
          <span className="truncate" style={place(484, 85, 275)}>
            {shown.title}
          </span>
          {paper && <img src={getUiUrl(paper.art)} alt="" style={place(paper.left, 117)} />}
          <p
            className="m-0 overflow-y-auto whitespace-pre-wrap wrap-anywhere"
            style={place(437, 129, 316, 306)}
          >
            {shown.text}
          </p>
          <time dateTime={shown.sentAt} style={place(437, 480)}>
            {toDate(shown)}
          </time>
          <Popconfirm
            title={t('Delete this letter?')}
            okText={t('OK')}
            cancelText={t('Cancel')}
            getPopupContainer={(node) => node.closest('dialog') ?? document.body}
            onConfirm={() => {
              deleteLetter.mutate(shown.id);
            }}
          >
            <GameButton
              art="mail-delete"
              label={t('Delete')}
              disabled={deleteLetter.isPending}
              style={place(677, 466)}
            />
          </Popconfirm>
          <GameButton
            art="mail-reply"
            label={t('Answer')}
            style={place(697, 60)}
            onClick={() => {
              setWritingTo(shown.from);
            }}
          />
        </article>
      )}
      <GameButton art="ok" label={t('Close')} style={place(694, 533)} onClick={onClose} />
      {writingTo !== undefined && (
        <WriteLetter
          to={writingTo}
          onClose={() => {
            setWritingTo(undefined);
          }}
        />
      )}
    </GameDialog>
  );
};

export default MailDialog;
