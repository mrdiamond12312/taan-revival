import { useGoods } from '@/hooks/useGoods';
import { useDyedPicture } from '@/services/art/services';

type TItemIconProps = {
  itemId: number;
  /** The colors someone chose for it. */
  dyes?: readonly number[] | undefined;
};

/** The picture of a gem, a ring or something to wear, as large as the box around it. */
const ItemIcon: React.FC<TItemIconProps> = ({ itemId, dyes }) => {
  const { picture, isGem } = useGoods()(itemId);
  const source = useDyedPicture(picture, itemId, dyes);
  return (
    <span className="block size-full overflow-hidden">
      {/* Only the top left corner has something: 39 of 64 pixels, and 81 of 128 for gems. */}
      <img src={source} alt="" className={`max-w-none ${isGem ? 'w-[158%]' : 'w-[164%]'}`} />
    </span>
  );
};

export default ItemIcon;
