import GameButton from '@/components/GameButton';
import { t } from '@/helpers/translate';

type TPagerProps = {
  /** From 0. */
  page: number;
  count: number;
  onChange: (page: number) => void;
  style?: React.CSSProperties;
};

const Pager: React.FC<TPagerProps> = ({ page, count, onChange, style }) => {
  return (
    <div role="group" className="flex items-center justify-between" style={style}>
      <GameButton
        art="previous-page"
        label={t('Previous page')}
        disabled={page === 0}
        onClick={() => {
          onChange(page - 1);
        }}
      />
      <span role="status" className="font-bold">
        {page + 1}/{count}
      </span>
      <GameButton
        art="next-page"
        label={t('Next page')}
        disabled={page >= count - 1}
        onClick={() => {
          onChange(page + 1);
        }}
      />
    </div>
  );
};

export default Pager;
