import Icon, { type TIconName } from '@/components/Icon';

type TIconButtonProps = Omit<React.ComponentProps<'button'>, 'aria-label' | 'children'> & {
  icon: TIconName;
  label: string;
};

const IconButton: React.FC<TIconButtonProps> = ({ icon, label, ...props }) => (
  <button
    type="button"
    aria-label={label}
    title={label}
    className="flex size-5.5 shrink-0 items-center justify-center rounded-full border border-white/40 bg-black/40 text-xs text-white enabled:cursor-pointer enabled:hover:bg-amber-500 enabled:hover:text-black disabled:opacity-40"
    {...props}
  >
    <Icon name={icon} />
  </button>
);

export default IconButton;
