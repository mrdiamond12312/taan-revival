import type { TCharacter, TMatchState, TTeam } from '@taan/game';

export type TResultGroup = {
  team: TTeam;
  /** Undefined after a draw. */
  isWon?: boolean;
  /** The half of the table it is in: 0 is the upper one. */
  half: 0 | 1;
  characters: TCharacter[];
};

/** Winners above losers. In a mission everybody shares the end. */
export const getResultGroups = ({
  characters,
  mission,
  winner,
}: Pick<TMatchState, 'characters' | 'mission' | 'winner'>): TResultGroup[] => {
  const players = characters.filter(({ monsterId }) => !monsterId);
  if (mission) {
    const isWon = winner === 2;
    return [{ team: 2, isWon, half: isWon ? 0 : 1, characters: players }];
  }
  const teams: TTeam[] = winner === 2 ? [2, 1] : [1, 2];
  return teams.map((team, index) => ({
    team,
    isWon: winner === 'draw' ? undefined : winner === team,
    half: index === 0 ? 0 : 1,
    characters: players.filter((character) => character.team === team),
  }));
};

/** In whole percent, as the original rounds it down. */
export const getAccuracy = ({ shots, hits }: TCharacter['score']): number =>
  shots > 0 ? Math.floor((hits / shots) * 100) : 0;
