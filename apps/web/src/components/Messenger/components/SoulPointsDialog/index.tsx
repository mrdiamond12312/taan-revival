import { getSoulPrice, ROOM_CAPACITY, SOUL_BONUS, type TSoulBonus } from '@taan/game';

import GameButton from '@/components/GameButton';
import GlassDialog from '@/components/GlassDialog';
import { getUiUrl } from '@/constants/ui-art';
import { t } from '@/helpers/translate';
import { useSetSoulBonus } from '@/services/mates/services';

const TEAM_SIZES = Array.from({ length: ROOM_CAPACITY / 2 }, (_, index) => index + 1);
const KINDS = [
  { kind: 'exp', on: 'soul-exp-on', off: 'soul-exp-off', name: t('experience') },
  { kind: 'gold', on: 'soul-gold-on', off: 'soul-gold-off', name: t('gold') },
] as const;

type TSoulPointsDialogProps = { points: number; bonus: TSoulBonus; onClose: () => void };

/**
 * The original's switches, two for each kind. Its own window for them has Korean words in its
 * picture, so they are in the plain one here.
 */
const SoulPointsDialog: React.FC<TSoulPointsDialogProps> = ({ points, bonus, onClose }) => {
  const { mutate: setBonus, isPending } = useSetSoulBonus();
  return (
    <GlassDialog label={t('Use soul points')} width={300} height={300} onClose={onClose}>
      <div className="flex flex-col items-center gap-2 px-4 pt-2 text-center">
        <p className="m-0 flex items-center gap-1 text-base">
          <img src={getUiUrl('soul-icon')} alt="" />
          {t('You have {count} soul points', { count: points.toLocaleString('vi-VN') })}
        </p>
        {KINDS.map(({ kind, on, off, name }) => (
          <div key={kind} role="group" aria-label={name} className="flex gap-3">
            {[true, false].map((isOn) => (
              <GameButton
                key={String(isOn)}
                art={isOn ? on : off}
                label={t(isOn ? '+{percent}% {name}: on' : '+{percent}% {name}: off', {
                  percent: SOUL_BONUS[kind],
                  name,
                })}
                aria-pressed={bonus[kind] === isOn}
                // Not `disabled`, whose grey picture would flash with every click.
                onClick={() => {
                  if (!isPending) setBonus({ ...bonus, [kind]: isOn });
                }}
              />
            ))}
          </div>
        ))}
        <p className="m-0 text-xs">
          {t('Points for one match, for each of the two:')}
          <br />
          {TEAM_SIZES.map(
            (size) => `${size}:${size} = ${getSoulPrice(size, { exp: true, gold: false })}`,
          ).join(' · ')}
        </p>
      </div>
    </GlassDialog>
  );
};

export default SoulPointsDialog;
