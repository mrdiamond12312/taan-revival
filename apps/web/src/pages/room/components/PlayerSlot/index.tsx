import { getForm, getWeaponName, type TBotLevel, type TRoomPlayer } from '@taan/game';

import GameButton from '@/components/GameButton';
import GuildBar from '@/components/GuildBar';
import IconButton from '@/components/IconButton';
import ItemIcon from '@/components/ItemIcon';
import LevelBadge from '@/components/LevelBadge';
import Portrait from '@/components/Portrait';
import WeaponIcon from '@/components/WeaponIcon';
import { getUiUrl } from '@/constants/ui-art';
import { place } from '@/helpers/place';
import { t } from '@/helpers/translate';

type TPlayerSlotProps = {
  player: TRoomPlayer;
  isHost: boolean;
  left: number;
  top: number;
  onKick?: () => void;
  onAddFriend?: () => void;
  onInfo?: () => void;
  onLevel?: () => void;
  onWeapon?: () => void;
  onTrait?: () => void;
  onGear?: (change: { hasSet?: boolean; hasRing?: boolean }) => void;
};

const LEVEL_COLORS: Record<TBotLevel, string> = {
  easy: 'bg-green-800',
  normal: 'bg-blue-800',
  hard: 'bg-orange-800',
  nightmare: 'bg-red-900',
};

/** What the host can take from a bot: the pictures of some clothes and of the diamond ring. */
const GEAR = [
  { key: 'hasSet', itemId: 845, left: 8, name: 'Set bonus of {name}' },
  { key: 'hasRing', itemId: 986, left: 38, name: 'Weapon ring of {name}' },
] as const;

const PlayerSlot: React.FC<TPlayerSlotProps> = ({
  player,
  isHost,
  left,
  top,
  onKick,
  onAddFriend,
  onInfo,
  onLevel,
  onWeapon,
  onTrait,
  onGear,
}) => {
  const isRed = player.team === 1;
  const color = isRed ? 'red' : 'blue';
  const statusTop = player.guild ? 44 : 24;
  const nameLeft = player.level ? 36 : 10;
  const feet = isRed ? 71 : 135;
  /** Of a friend to add, or of a bot's character: never both. */
  const iconLeft = onKick ? 164 : 185;
  return (
    <li
      style={{
        ...place(left, top, 206, 197),
        backgroundImage: `url(${getUiUrl(`slot-${color}`)})`,
      }}
    >
      {player.level && <LevelBadge level={player.level} style={place(-4, -7)} />}
      <strong
        className="truncate text-white"
        style={place(nameLeft, 1, (onAddFriend ?? onTrait) ? iconLeft - nameLeft - 2 : 144)}
      >
        {player.name}
      </strong>
      {player.guild && (
        <GuildBar art="guild-bar-slot" name={player.guild} style={place(4, 23, 198, 20)} />
      )}
      {/* The teams look at each other. */}
      <Portrait
        playerId={player.id}
        outfit={player.outfit}
        dyes={player.dyes}
        sex={player.sex}
        x={feet}
        y={186}
        isFlipped={isRed}
      />
      <span className="sr-only">{getWeaponName(player.weaponId)}</span>
      <WeaponIcon
        weaponId={getForm(player.abilities, player.weaponId)}
        isFlipped={!isRed}
        style={place(isRed ? 83 : -5, 88)}
      />
      {onInfo && (
        <button
          type="button"
          aria-label={t('View info of {name}', { name: player.name })}
          title={t('View info of {name}', { name: player.name })}
          className="cursor-pointer rounded hover:bg-white/20"
          style={place(feet - 45, 66, 90, 126)}
          onClick={onInfo}
        />
      )}
      {onWeapon && (
        <button
          type="button"
          aria-label={t('Choose the weapon of {name}', { name: player.name })}
          title={t('Choose the weapon of {name}', { name: player.name })}
          className="cursor-pointer rounded hover:bg-white/20"
          style={place(isRed ? 104 : 4, 100, 98, 92)}
          onClick={onWeapon}
        />
      )}
      {isHost && <img src={getUiUrl('text-host')} alt={t('Host')} style={place(132, statusTop)} />}
      {!isHost && player.isReady && (
        <img src={getUiUrl(`text-ready-${color}`)} alt={t('Ready')} style={place(132, statusTop)} />
      )}
      {player.botLevel && (
        <button
          type="button"
          aria-label={t('Level of {name}: {level}', {
            name: player.name,
            level: t(player.botLevel),
          })}
          title={t('Change the level')}
          disabled={!onLevel}
          className="rounded bg-black/45 enabled:cursor-pointer enabled:hover:bg-black/70"
          style={place(8, 26, 90, 24)}
          onClick={onLevel}
        >
          <span
            className={`rounded-sm text-center text-xs leading-5 font-black text-amber-200 ${LEVEL_COLORS[player.botLevel]}`}
            style={place(4, 2, 82, 20)}
          >
            {t(player.botLevel)}
          </span>
        </button>
      )}
      {player.botLevel &&
        GEAR.map(({ key, itemId, left: gearLeft, name }) => {
          const label = t(name, { name: player.name });
          return (
            <button
              key={key}
              type="button"
              aria-label={label}
              aria-pressed={Boolean(player[key])}
              title={`${label}: ${t(player[key] ? 'On' : 'Off')}`}
              disabled={!onGear}
              className={`rounded border bg-black/45 enabled:cursor-pointer enabled:hover:bg-black/70 ${player[key] ? 'border-amber-300' : 'border-transparent opacity-50 grayscale'}`}
              style={place(gearLeft, 53, 27, 27)}
              onClick={() => onGear?.({ [key]: !player[key] })}
            >
              <ItemIcon itemId={itemId} />
            </button>
          );
        })}
      {onAddFriend && (
        <IconButton
          icon="add"
          label={t('Add {name} as a friend', { name: player.name })}
          style={place(iconLeft, 2, 17, 17)}
          onClick={onAddFriend}
        />
      )}
      {onTrait && (
        <IconButton
          icon="mood"
          label={t('Choose the character of {name}', { name: player.name })}
          style={place(iconLeft, 2, 17, 17)}
          onClick={onTrait}
        />
      )}
      {onKick && (
        <GameButton
          art="kick"
          label={t('Send {name} away', { name: player.name })}
          style={place(185, 2)}
          onClick={onKick}
        />
      )}
    </li>
  );
};

export default PlayerSlot;
