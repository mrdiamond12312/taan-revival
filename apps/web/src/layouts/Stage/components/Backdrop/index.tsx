import { getUiUrl } from '@/constants/ui-art';

const CORNERS = [
  'top-0 right-0',
  'top-0 left-0 -scale-x-100',
  'right-0 bottom-0 -scale-y-100',
  'bottom-0 left-0 -scale-100',
];

/** The screens are pages of the original's notebook, so its cover lies around them. */
const Backdrop: React.FC = () => {
  return (
    <div
      aria-hidden
      className="absolute inset-0 -z-10 brightness-75"
      style={{ backgroundImage: `url(${getUiUrl('leather')})` }}
    >
      <div className="absolute inset-0 bg-radial from-transparent from-40% to-black/60" />
      {CORNERS.map((corner) => (
        <img
          key={corner}
          src={getUiUrl('leather-corner')}
          alt=""
          className={`absolute ${corner}`}
        />
      ))}
    </div>
  );
};

export default Backdrop;
