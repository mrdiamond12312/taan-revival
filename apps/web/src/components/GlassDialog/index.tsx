import GameButton from '@/components/GameButton';
import GameDialog from '@/components/GameDialog';
import { place } from '@/helpers/place';
import { t } from '@/helpers/translate';

type TGlassDialogProps = {
  label: string;
  width: number;
  height: number;
  onClose: () => void;
  /** Placed from the upper left corner of the window. The title takes 22 pixels. */
  children: React.ReactNode;
};

/** The original's dark window, for whatever has no picture of its own there. */
const GlassDialog: React.FC<TGlassDialogProps> = ({ label, width, height, onClose, children }) => (
  <GameDialog label={label} width={width} height={height} onClose={onClose}>
    <div className="glass absolute inset-0" />
    <div className="absolute inset-0 font-readable text-[13px] text-white">
      <h2 className="m-0 text-center text-sm/6 font-normal">{label}</h2>
      <GameButton art="close" label={t('Close')} style={place(width - 21, 3)} onClick={onClose} />
      {children}
    </div>
  </GameDialog>
);

export default GlassDialog;
