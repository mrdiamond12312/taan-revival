import { t } from '@/helpers/translate';

type TPromptProps = {
  text: string;
  acceptLabel: string;
  isPending: boolean;
  onAccept: () => void;
  onRefuse: () => void;
  /** Two of them can be there at once. */
  isLower?: boolean;
};

/** Not a modal window: it would take the keyboard from someone who is writing, and Enter accepts. */
const Prompt: React.FC<TPromptProps> = ({
  text,
  acceptLabel,
  isPending,
  onAccept,
  onRefuse,
  isLower = false,
}) => (
  <section
    role="alert"
    className={`fixed left-1/2 z-20 w-[360px] -translate-x-1/2 scale-(--ui-scale) font-readable text-sm text-white drop-shadow-2xl ${isLower ? 'top-64' : 'top-24'}`}
  >
    <div className="glass flex flex-col items-center gap-3 px-4 py-3 text-center">
      <p className="m-0 max-w-full text-base wrap-anywhere">{text}</p>
      <div className="flex gap-4">
        <button
          type="button"
          className="glass-button min-w-20"
          disabled={isPending}
          onClick={onAccept}
        >
          {acceptLabel}
        </button>
        <button
          type="button"
          className="glass-button min-w-20"
          disabled={isPending}
          data-sound="draw"
          onClick={onRefuse}
        >
          {t('Refuse')}
        </button>
      </div>
    </div>
  </section>
);

export default Prompt;
