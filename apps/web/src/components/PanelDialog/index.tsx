import GameButton from '@/components/GameButton';
import GameDialog from '@/components/GameDialog';
import { place } from '@/helpers/place';
import { t } from '@/helpers/translate';

type TPanelDialogProps = {
  label: string;
  width: number;
  height: number;
  onClose: () => void;
  children: React.ReactNode;
};

/** A window for lists, on the original's empty panel. */
const PanelDialog: React.FC<TPanelDialogProps> = ({ label, width, height, onClose, children }) => (
  <GameDialog label={label} width={width} height={height} onClose={onClose}>
    <div className="panel absolute inset-0 flex flex-col gap-2 p-2">
      <strong className="text-white" style={place(6, -20)}>
        {label}
      </strong>
      <GameButton
        art="close"
        label={t('Close')}
        style={{ ...place(0, -20), left: 'auto', right: 2 }}
        onClick={onClose}
      />
      {children}
    </div>
  </GameDialog>
);

export default PanelDialog;
