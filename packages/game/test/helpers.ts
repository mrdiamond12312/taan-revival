import {
  createMatch,
  TERRAIN,
  type TActionResult,
  type TMatchPlayer,
  type TMatchState,
  type TTerrain,
} from '../src';

export const GROUND = 400;

/** Flat breakable ground from `GROUND` down, over a floor of `floor`. */
export const createTerrain = (width = 1600, height = 600, floor: number = TERRAIN.SOLID) => {
  const cells = new Uint8Array(width * height);
  cells.fill(TERRAIN.DESTRUCTIBLE, GROUND * width);
  cells.fill(floor, (height - 20) * width);
  return { width, height, cells } satisfies TTerrain;
};

export const createPlayers = (...teams: (1 | 2)[]): TMatchPlayer[] =>
  teams.map((team, index) => ({
    id: `p${index}`,
    name: `Player ${index}`,
    team,
    weaponId: 'cannon',
  }));

/** Everyone in a row, 200 pixels apart, in the order given; the first one plays. */
export const startMatch = (terrain: TTerrain, ...teams: (1 | 2)[]): TMatchState => {
  const state = createMatch({
    mode: 'notem',
    mapId: 'test',
    seed: 1,
    terrain,
    spawns: teams.map((_, index) => ({ x: 400 + index * 200, y: 100, team: 0 })),
    players: createPlayers(...teams),
  });
  const characters = state.characters.map((character, index) => ({
    ...character,
    x: 400 + index * 200,
  }));
  return { ...state, characters, activeId: 'p0', wind: 0, boxes: [] };
};

/** Everyone on a slope on which each weapon can be fired at this angle, to the right. */
export const leanFor = (state: TMatchState, angle: number): TMatchState => ({
  ...state,
  characters: state.characters.map((character) => ({ ...character, slope: angle - 40 })),
});

export const expectOk = (result: TActionResult) => {
  if (!result.ok) throw new Error(result.reason);
  return result;
};

/** `toEqual` takes minutes on a million cells. */
export const hasSameCells = (a: TTerrain, b: TTerrain): boolean =>
  a.cells.every((cell, index) => cell === b.cells[index]);
