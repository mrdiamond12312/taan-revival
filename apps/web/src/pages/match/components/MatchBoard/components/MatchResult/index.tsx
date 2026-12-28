import { getBonuses, getReward, hasMedal, MEDALS, type TMatchState } from '@taan/game';

import ChatBox from '@/components/ChatBox';
import Digits from '@/components/Digits';
import GameScreen from '@/components/GameScreen';
import LevelBadge from '@/components/LevelBadge';
import Portrait from '@/components/Portrait';
import { getUiUrl } from '@/constants/ui-art';
import { place } from '@/helpers/place';
import { t } from '@/helpers/translate';
import ExpBar from '@/pages/match/components/MatchBoard/components/MatchResult/components/ExpBar';
import ResultCards from '@/pages/match/components/MatchBoard/components/MatchResult/components/ResultCards';
import ResultStage from '@/pages/match/components/MatchBoard/components/MatchResult/components/ResultStage';
import {
  getAccuracy,
  getResultGroups,
} from '@/pages/match/components/MatchBoard/components/MatchResult/helpers/get-result-groups';
import { useResultCards } from '@/pages/match/components/MatchBoard/components/MatchResult/hooks/useResultCards';

type TMatchResultProps = {
  state: TMatchState;
  winner: NonNullable<TMatchState['winner']>;
  playerId: string;
  onClose: () => void;
};

/* All positions are from a picture of the original. */
const HALVES = [
  { top: 127, rows: [150, 184, 217, 250] },
  { top: 269, rows: [292, 325, 358, 392] },
] as const;
const ROW_HEIGHT = 32;
/** Where the characters stand: a place for four, or closer together. Winners are on a podium. */
const STAND_MIDDLES = { left: 270, right: 737 };
const STAND_FEET = { win: 655, lose: 682 };
const STAND_SPACE = 62;
/** The middle and the width of each column. */
const COLUMNS = {
  exp: [366, 116],
  gold: [452, 52],
  damage: [507, 52],
  kills: [550, 38],
  assists: [596, 56],
  accuracy: [650, 52],
} as const;
const COLUMN_LABELS = { damage: 'Damage', kills: 'Kills', assists: 'Assists' } as const;
const MEDAL_LEFT = { damage: 477, kills: 529, assists: 566 };
/** On top of the grey badges. Those for a PC room, events and medals are never earned here. */
const BONUSES = [
  ['jewelry', 726, 'Accessory bonus'],
  ['friends', 770, 'Friend bonus'],
] as const;
const WINS = { 1: 'Red team wins', 2: 'Blue team wins' } as const;

const cell = (column: keyof typeof COLUMNS, middle: number) => {
  const [x, width] = COLUMNS[column];
  return {
    ...place(x - width / 2, middle - ROW_HEIGHT / 2, width, ROW_HEIGHT),
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
  };
};

/** The original's last screen of a match. */
const MatchResult: React.FC<TMatchResultProps> = ({ state, winner, playerId, onClose }) => {
  const team = state.characters.find(({ id }) => id === playerId)?.team;
  const hasWon = winner === team;
  const outcome = winner === 'draw' ? 'Draw' : hasWon ? 'You won!' : 'You lost';
  const groups = getResultGroups(state);
  const { cards, isPicking } = useResultCards(onClose);

  // Blue is always on the left, as in the room. After a draw, both teams have lost.
  const stands = groups.map(({ team: side, isWon, characters }) => ({
    side: side === 2 ? ('left' as const) : ('right' as const),
    scene: isWon ? ('win' as const) : ('lose' as const),
    characters,
  }));

  return (
    <GameScreen art="bg-result">
      <h1 className="sr-only">{t('Game result')}</h1>
      <p className="sr-only">
        {t(outcome)}.{' '}
        {!state.mission && t(winner === 'draw' ? 'Nobody is left standing' : WINS[winner])}
      </p>
      <ResultStage
        left={stands.find(({ side }) => side === 'left')?.scene}
        right={stands.find(({ side }) => side === 'right')?.scene}
      />
      {isPicking && cards ? (
        <ResultCards {...cards} playerId={playerId} />
      ) : (
        <>
          <img src={getUiUrl('result-table')} alt="" style={place(81, 94)} />
          {groups.map(({ team: side, isWon, half, characters }) => {
            const { top, rows } = HALVES[half];
            return (
              <div key={half}>
                <img
                  src={getUiUrl(side === 1 ? 'result-red' : 'result-blue')}
                  alt=""
                  style={place(98, top)}
                />
                {isWon !== undefined && (
                  <img
                    src={getUiUrl(isWon ? 'result-win' : 'result-lose')}
                    alt={isWon ? 'WIN' : 'LOSE'}
                    style={isWon ? place(106, top + 39) : place(111, top + 25)}
                  />
                )}
                {characters.map((character, index) => {
                  const { id, name, score } = character;
                  const middle = rows[index] ?? 0;
                  const { exp, gold } = getReward(state, id);
                  const bonuses = getBonuses(state, character);
                  return (
                    <dl key={id} className="text-black">
                      {id === playerId && (
                        <img src={getUiUrl('result-mine')} alt="" style={place(137, middle - 22)} />
                      )}
                      {character.level !== undefined && (
                        <LevelBadge level={character.level} style={place(133, middle - 17)} />
                      )}
                      <dt className="sr-only">{t('Name')}</dt>
                      <dd className="truncate" style={place(179, middle - 10, 130, 20)}>
                        {name}
                      </dd>
                      <dt className="sr-only">Exp</dt>
                      <dd style={cell('exp', middle)}>
                        <ExpBar had={character.exp} change={exp} />
                      </dd>
                      <dt className="sr-only">{t('Gold')}</dt>
                      <dd style={cell('gold', middle)}>
                        <Digits art="result-gold" value={`+${gold}`} />
                      </dd>
                      {MEDALS.map((medal) => (
                        <div key={medal}>
                          <dt className="sr-only">{t(COLUMN_LABELS[medal])}</dt>
                          {hasMedal(state, character, medal) && (
                            <img
                              src={getUiUrl(`medal-${medal}`)}
                              alt=""
                              style={place(MEDAL_LEFT[medal], middle - 21)}
                            />
                          )}
                          <dd style={cell(medal, middle)}>
                            <Digits art="result-value" value={score[medal]} />
                          </dd>
                        </div>
                      ))}
                      <dt className="sr-only">{t('Accuracy')}</dt>
                      <dd style={cell('accuracy', middle)}>
                        <Digits art="result-value" value={getAccuracy(score)} />
                        <img src={getUiUrl('digits-result-percent')} alt="%" />
                      </dd>
                      <img
                        src={getUiUrl('result-no-bonus')}
                        alt=""
                        style={place(682, middle - 17)}
                      />
                      {BONUSES.filter(([kind]) => bonuses[kind].exp + bonuses[kind].gold > 0).map(
                        ([kind, left, label]) => (
                          <img
                            key={kind}
                            src={getUiUrl(`result-bonus-${kind}`)}
                            alt={t(label)}
                            style={place(left, middle - 16)}
                          />
                        ),
                      )}
                    </dl>
                  );
                })}
              </div>
            );
          })}
        </>
      )}

      {stands.flatMap(({ side, scene, characters }) => {
        const count = characters.length;
        const space = Math.min(STAND_SPACE, (STAND_SPACE * 4) / count);
        return characters.map(({ id, outfit, dyes, sex }, index) => (
          <Portrait
            key={id}
            playerId={id}
            outfit={outfit}
            dyes={dyes}
            sex={sex}
            x={STAND_MIDDLES[side] + (index - (count - 1) / 2) * space}
            y={STAND_FEET[scene]}
            isFlipped={side === 'right'}
            mood={scene === 'win' ? 'happy' : 'sad'}
          />
        ));
      })}
      {state.mission && (
        <img
          src={getUiUrl(hasWon ? 'mission-clear' : 'mission-failed')}
          alt={
            hasWon
              ? t('Mission clear')
              : t('Mission failed at level {level}', { level: state.mission.level })
          }
          style={place(614, 560)}
        />
      )}
      {winner === 'draw' && (
        <p className="text-center text-5xl font-bold" style={place(412, 540, 200)}>
          {t('Draw')}
        </p>
      )}
      <ChatBox x={92} y={440} rows={4} width={400} />
    </GameScreen>
  );
};

export default MatchResult;
