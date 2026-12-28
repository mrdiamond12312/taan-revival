import { getForm, getWeaponName, type TLoading, type TMatchState } from '@taan/game';

import GameScreen from '@/components/GameScreen';
import Portrait from '@/components/Portrait';
import WeaponIcon from '@/components/WeaponIcon';
import { getUiUrl } from '@/constants/ui-art';
import { place } from '@/helpers/place';
import { t } from '@/helpers/translate';

/** `share` goes from 0 to 1. At 1 the match waits for the other players. */
type TMatchLoadingProps = { state: TMatchState; share: number; loading: TLoading };

/** Where the cards are in the picture: a row for each team, blue above. */
const CARD_LEFT = 78;
const CARD_STEP = 222;
const CARD_TOPS = { 1: 442, 2: 128 } as const;
const CARDS = [0, 1, 2, 3];

/** The original's, with a card for everyone who plays. */
const MatchLoading: React.FC<TMatchLoadingProps> = ({ state, share, loading }) => {
  const percent = Math.round(share * 100);
  return (
    <GameScreen art="bg-match-loading">
      {([2, 1] as const).map((team) => {
        const players = state.characters.filter((c) => c.team === team && !c.monsterId);
        return CARDS.map((index) => {
          const player = players[index];
          // Red's row fills from the right, where its name is: the user's rule.
          const column = team === 1 ? CARDS.length - 1 - index : index;
          const left = CARD_LEFT + column * CARD_STEP;
          return (
            <div
              key={`${team} ${index}`}
              style={{
                ...place(left, CARD_TOPS[team], 206, 197),
                backgroundImage: `url(${getUiUrl(player ? 'card-front' : 'card-back')})`,
              }}
            >
              {player && (
                <>
                  <strong className="truncate text-white" style={place(10, 1, 186)}>
                    {player.name}
                  </strong>
                  <Portrait
                    playerId={player.id}
                    outfit={player.outfit}
                    dyes={player.dyes}
                    sex={player.sex}
                    x={71}
                    y={186}
                  />
                  <span
                    className="text-center text-sm font-bold text-white [text-shadow:0_0_3px_#3a1405,0_0_3px_#3a1405]"
                    style={place(10, 26, 186)}
                  >
                    {loading[player.id] ?? 100}%
                  </span>
                  <span className="sr-only">{getWeaponName(player.weaponId)}</span>
                  <WeaponIcon
                    weaponId={getForm(player.abilities, player.weaponId)}
                    style={place(83, 88)}
                  />
                </>
              )}
            </div>
          );
        });
      })}
      {/* The letters fill only the top left 74 x 50 of their picture: this centers them, not the picture. */}
      {!state.mission && <img src={getUiUrl('text-versus')} alt="" style={place(475, 359)} />}
      <div
        role="progressbar"
        aria-label={t('Loading the match')}
        aria-valuenow={percent}
        className="overflow-hidden rounded-full border-2 border-[#5a3208] bg-[#2a1000]"
        style={place(312, 674, 400, 24)}
      >
        <div
          className="h-full bg-linear-to-b from-[#ffe27a] to-[#f08a1c] transition-[width] duration-300"
          style={{ width: `${percent}%` }}
        />
        <span
          role="status"
          className="absolute inset-0 flex items-center justify-center text-sm font-bold text-white [text-shadow:0_0_3px_#3a1405,0_0_3px_#3a1405]"
        >
          {share < 1 ? `${percent}%` : t('Waiting for the other players')}
        </span>
      </div>
    </GameScreen>
  );
};

export default MatchLoading;
