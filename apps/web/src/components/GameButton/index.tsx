import { BUTTONS, getUiUrl, type TButtonArt } from '@/constants/ui-art';

type TGameButtonProps = Omit<React.ComponentProps<'button'>, 'aria-label' | 'children'> & {
  art: TButtonArt;
  label: string;
};

/** A button of the original. Its words are part of the picture, so `label` says them again. */
const GameButton: React.FC<TGameButtonProps> = ({
  art,
  label,
  type = 'button',
  className = '',
  style,
  ...props
}) => {
  const [width, height] = BUTTONS[art];
  return (
    <button
      type={type}
      aria-label={label}
      title={label}
      data-sound={art === 'no' ? 'draw' : undefined}
      className={`game-button ${className}`}
      style={{ width, height, backgroundImage: `url(${getUiUrl(`button-${art}`)})`, ...style }}
      {...props}
    />
  );
};

export default GameButton;
