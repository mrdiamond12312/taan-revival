type THoldButtonProps = {
  label: string;
  isDisabled: boolean;
  className?: string;
  onPress: () => void;
  onRelease: () => void;
  /** The system took the pointer away, so letting go was not the player's choice. */
  onCancel: () => void;
  children: React.ReactNode;
};

/** Acts for as long as it is held, by touch, mouse or the Enter key. */
const HoldButton: React.FC<THoldButtonProps> = ({
  label,
  isDisabled,
  className = '',
  onPress,
  onRelease,
  onCancel,
  children,
}) => {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={isDisabled}
      // Charging and shooting have their own.
      data-sound="none"
      className={`cursor-pointer touch-none dial select-none active:brightness-75 disabled:cursor-default disabled:opacity-40 ${className}`}
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId);
        onPress();
      }}
      onPointerUp={onRelease}
      onPointerCancel={onCancel}
      onKeyDown={(event) => {
        if (event.key === 'Enter' && !event.repeat) onPress();
      }}
      onKeyUp={(event) => {
        if (event.key === 'Enter') onRelease();
      }}
      onContextMenu={(event) => {
        event.preventDefault();
      }}
    >
      {children}
    </button>
  );
};

export default HoldButton;
