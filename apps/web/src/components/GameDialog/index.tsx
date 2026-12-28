import { useEffect, useRef } from 'react';

import { getUiUrl } from '@/constants/ui-art';

type TGameDialogProps = {
  /** Or `children` draw the window themselves. */
  art?:
    | 'dialog-create-room'
    | 'dialog-options'
    | 'dialog-captains'
    | 'dialog-weapon'
    | 'dialog-bag'
    | 'dialog-jewelry'
    | 'dialog-info'
    | 'dialog-ranking'
    | 'dialog-mail'
    | 'dialog-mail-write'
    | 'dialog-shopping'
    | 'dialog-giving'
    | 'dialog-letter'
    | 'dialog-bingo'
    | 'dialog-bingo-ring';
  label: string;
  width: number;
  height: number;
  onClose: () => void;
  children: React.ReactNode;
};

const GameDialog: React.FC<TGameDialogProps> = ({
  art,
  label,
  width,
  height,
  onClose,
  children,
}) => {
  const dialogRef = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = dialogRef.current;
    dialog?.showModal();
    return () => {
      dialog?.close();
    };
  }, []);

  return (
    <dialog
      ref={dialogRef}
      aria-label={label}
      className="m-auto max-h-none max-w-none overflow-visible bg-transparent bg-no-repeat text-sm text-ink backdrop:bg-black/40"
      style={{
        width,
        height,
        // A match on a phone is drawn larger than some windows have room for.
        scale: `min(var(--ui-scale), ${window.innerHeight / height})`,
        backgroundImage: art && `url(${getUiUrl(art)})`,
      }}
      onCancel={(event) => {
        // React decides when it is gone.
        event.preventDefault();
        // One that this one was opened from stays.
        event.stopPropagation();
        onClose();
      }}
    >
      {children}
    </dialog>
  );
};

export default GameDialog;
