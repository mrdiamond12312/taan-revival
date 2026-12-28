import { getGhostEnergy, MAX_CHARGE, type TCharacter } from '@taan/game';

import Digits from '@/components/Digits';
import { getUiUrl } from '@/constants/ui-art';
import { place } from '@/helpers/place';
import { t } from '@/helpers/translate';

type TStatusOrbProps = { me: TCharacter | undefined };

/** The part of a turn that the arc covers when it is full. */
const ARC = 245;
/** At the lower right, where it starts to fill, up and over to the button on the left. */
const ARC_END = 270 + ARC;

/** The player's health fills the round glass, and the charge of the special shot runs around it: for
 * a ghost, how far it can still fly. */
const Fills: React.FC<{ me: TCharacter }> = ({ me }) => {
  const { health, maxHealth, charge, team, ghost } = me;
  const [value, max] = ghost
    ? [Math.round(ghost.energy), getGhostEnergy(me)]
    : [charge, MAX_CHARGE];
  const filled = (value / max) * ARC;
  const arc = `conic-gradient(from ${ARC_END - filled}deg at 64px 72px, #000 ${filled}deg, transparent 0)`;
  return (
    <>
      <span
        role="meter"
        aria-label={t(ghost ? 'Ghost movement' : 'Special shot')}
        aria-valuemin={0}
        aria-valuemax={max}
        aria-valuenow={value}
        style={{
          ...place(871, 16, 128, 112),
          backgroundImage: `url(${getUiUrl('hud-stamina')})`,
          maskImage: arc,
        }}
      />
      <span
        role="meter"
        aria-label={t('Health')}
        aria-valuemin={0}
        aria-valuemax={maxHealth}
        aria-valuenow={health}
        style={{
          ...place(898, 45, 82, 82),
          backgroundImage: `url(${getUiUrl(team === 1 ? 'hud-health-red' : 'hud-health-blue')})`,
          clipPath: `inset(${100 - (health / maxHealth) * 100}% 0 0)`,
        }}
      />
    </>
  );
};

/** The frame of the panel is glass with marks: what fills it is behind, the number in front. */
const StatusOrb: React.FC<TStatusOrbProps> = ({ me }) => (
  <>
    {me && <Fills me={me} />}
    <span style={{ ...place(0, 0, 1024, 128), backgroundImage: `url(${getUiUrl('hud-main')})` }} />
    {me && (
      <span className="text-center" style={place(898, 80, 74)}>
        <Digits art="health" value={me.health} />
      </span>
    )}
  </>
);

export default StatusOrb;
