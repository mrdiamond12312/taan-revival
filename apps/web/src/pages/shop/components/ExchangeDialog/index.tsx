import { GOLD_PER_SILVER } from '@taan/game';
import { useState } from 'react';

import GameButton from '@/components/GameButton';
import PanelDialog from '@/components/PanelDialog';
import { t, translateMessage } from '@/helpers/translate';
import { useExchange } from '@/services/wardrobe/services';

type TExchangeDialogProps = { gold: number; onClose: () => void };

/** Changes gold into silver. */
const ExchangeDialog: React.FC<TExchangeDialogProps> = ({ gold, onClose }) => {
  const exchange = useExchange();
  const most = Math.floor(gold / GOLD_PER_SILVER);
  const [silver, setSilver] = useState(most);
  const isValid = Number.isInteger(silver) && silver >= 1 && silver <= most;
  return (
    <PanelDialog label={t('Gold for silver')} width={320} height={210} onClose={onClose}>
      <form
        className="flex flex-1 flex-col gap-2 p-2 font-readable"
        onSubmit={(event) => {
          event.preventDefault();
          if (isValid) exchange.mutate(silver, { onSuccess: onClose });
        }}
      >
        <p>{t('{gold} gold for 1 silver. There is no way back.', { gold: GOLD_PER_SILVER })}</p>
        <label className="flex items-center justify-between">
          {t('Silver to get')}
          <input
            autoFocus
            type="number"
            min={1}
            max={most}
            value={silver || ''}
            className="w-28 rounded border border-amber-900 bg-white px-1 text-right"
            onChange={({ target }) => {
              setSilver(target.valueAsNumber || 0);
            }}
          />
        </label>
        <p className="flex justify-between">
          {t('Costs')}
          <b>
            {(silver * GOLD_PER_SILVER).toLocaleString('en-US')} / {gold.toLocaleString('en-US')}{' '}
            {t('Gold')}
          </b>
        </p>
        <p role="alert" className="flex-1 font-bold text-red-700">
          {exchange.error
            ? translateMessage(exchange.error.message)
            : silver > most && t('Not enough gold')}
        </p>
        <GameButton
          type="submit"
          art="yes"
          label={t('Exchange')}
          disabled={!isValid || exchange.isPending}
          className="self-end"
        />
      </form>
    </PanelDialog>
  );
};

export default ExchangeDialog;
