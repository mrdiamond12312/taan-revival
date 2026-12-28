import { Popconfirm } from 'antd';

import type { TIconName } from '@/components/Icon';
import IconButton from '@/components/IconButton';
import { t } from '@/helpers/translate';

type TConfirmIconProps = {
  icon: TIconName;
  label: string;
  question: string;
  onConfirm: () => void;
};

/** Asks before it does anything. */
const ConfirmIcon: React.FC<TConfirmIconProps> = ({ icon, label, question, onConfirm }) => (
  <Popconfirm
    title={question}
    okText={t('OK')}
    cancelText={t('Cancel')}
    // Inside the window, which is above everything else.
    getPopupContainer={(node) => node.closest('dialog') ?? document.body}
    onConfirm={onConfirm}
  >
    <IconButton icon={icon} label={label} />
  </Popconfirm>
);

export default ConfirmIcon;
