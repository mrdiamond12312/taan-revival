import { getWeaponIconUrl } from '@/services/art/api-services';

type TWeaponIconProps = {
  weaponId: string;
  /** Leans left instead of right. */
  isFlipped?: boolean;
  style: React.CSSProperties;
};

/** Decoration: the name is always next to it. Hidden for the dragon, which has no picture. */
const WeaponIcon: React.FC<TWeaponIconProps> = ({ weaponId, isFlipped = false, style }) => {
  return (
    <img
      key={weaponId}
      src={getWeaponIconUrl(weaponId)}
      alt=""
      draggable={false}
      className={`max-w-none ${isFlipped ? '-scale-x-100' : ''}`}
      style={style}
      onError={({ currentTarget }) => {
        currentTarget.style.visibility = 'hidden';
      }}
    />
  );
};

export default WeaponIcon;
