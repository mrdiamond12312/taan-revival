import Digits from '@/components/Digits';
import { getUiUrl } from '@/constants/ui-art';
import { t } from '@/helpers/translate';

type TPriceProps = { price: number; isSilver?: boolean | undefined };

/** What something costs, and in which money. */
const Price: React.FC<TPriceProps> = ({ price, isSilver = false }) => (
  <span className="flex items-center justify-between gap-1">
    <img
      src={getUiUrl(isSilver ? 'shop-silver' : 'shop-gold')}
      alt={t(isSilver ? 'Silver' : 'Gold')}
    />
    <Digits art="money" value={price.toLocaleString('en-US')} />
  </span>
);

export default Price;
