import Digits from '@/components/Digits';
import { getUiUrl } from '@/constants/ui-art';
import { place } from '@/helpers/place';
import { t } from '@/helpers/translate';

type TWindGaugeProps = {
  /** Below 0 to the left. */
  wind: number;
  lastWind: number;
};

const describe = (wind: number) => {
  if (wind === 0) return t('none');
  return t(wind < 0 ? '{speed} to the left' : '{speed} to the right', {
    speed: Math.abs(wind).toFixed(1),
  });
};

const WindGauge: React.FC<TWindGaugeProps> = ({ wind, lastWind }) => {
  return (
    <div
      role="img"
      aria-label={t('Wind {wind}, last turn {last}', {
        wind: describe(wind),
        last: describe(lastWind),
      })}
    >
      <img
        src={getUiUrl('wind-arrow')}
        alt=""
        className={`${wind ? '' : 'opacity-40'} ${wind < 0 ? '-scale-x-100' : ''}`}
        style={place(448, -2)}
      />
      <img src={getUiUrl('wind-text')} alt="" style={place(480, 2)} />
      <span className="flex justify-center" style={place(472, 21, 80)}>
        <Digits art="wind" value={Math.abs(wind).toFixed(1)} />
      </span>
      <img src={getUiUrl('last-wind')} alt="" style={place(384, 52)} />
      <span className="flex items-center gap-1" style={place(466, 53)}>
        <img
          src={getUiUrl('last-wind-text')}
          alt=""
          className="w-[46px] object-cover object-left"
        />
        {lastWind !== 0 && (
          <img src={getUiUrl(lastWind < 0 ? 'last-wind-left' : 'last-wind-right')} alt="" />
        )}
        <Digits art="last-wind" value={Math.abs(lastWind).toFixed(1)} />
      </span>
    </div>
  );
};

export default WindGauge;
