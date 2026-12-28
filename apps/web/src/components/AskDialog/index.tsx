import { type SyntheticEvent, useState } from 'react';

import GlassDialog from '@/components/GlassDialog';
import { t } from '@/helpers/translate';

type TAskDialogProps = {
  label: string;
  /** What to write, and what it takes. */
  text: string;
  initial?: string;
  maxLength: number;
  isValid: (value: string) => boolean;
  isPending: boolean;
  onSubmit: (value: string) => void;
  onClose: () => void;
};

/** One line to write, such as a name. */
const AskDialog: React.FC<TAskDialogProps> = ({
  label,
  text,
  initial = '',
  maxLength,
  isValid,
  isPending,
  onSubmit,
  onClose,
}) => {
  const [value, setValue] = useState(initial);
  const trimmed = value.trim();
  const submit = (event: SyntheticEvent) => {
    event.preventDefault();
    onSubmit(trimmed);
  };
  return (
    <GlassDialog label={label} width={320} height={170} onClose={onClose}>
      <form className="flex flex-col gap-3 px-4 pt-2" onSubmit={submit}>
        <p className="m-0 h-14 whitespace-pre-line">{text}</p>
        <input
          // It is what the window was opened for.
          autoFocus
          aria-label={label}
          autoComplete="off"
          maxLength={maxLength}
          value={value}
          className="glass-text px-1 py-0.5 text-white outline-none focus-visible:bg-black/40"
          onChange={(event) => {
            setValue(event.target.value);
          }}
        />
        <div className="flex justify-center gap-3">
          <button
            type="submit"
            disabled={!isValid(trimmed) || isPending}
            className="glass-button w-20"
          >
            {t('OK')}
          </button>
          <button type="button" className="glass-button w-20" onClick={onClose}>
            {t('Cancel')}
          </button>
        </div>
      </form>
    </GlassDialog>
  );
};

export default AskDialog;
