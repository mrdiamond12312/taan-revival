/*
 * The original's scarecrow practice, from its `mission_scarecrow1` and `mission_scarecrow2`: the
 * only two missions that its list has. Their `spread` of each move is left out, as nothing tells
 * what it does.
 */

export const DIFFICULTIES = ['easy', 'normal', 'hard'] as const;
export type TDifficulty = (typeof DIFFICULTIES)[number];

/** What each difficulty multiplies. */
export const DIFFICULTY_FACTORS: Record<TDifficulty, { turns: number; moves: number }> = {
  easy: { turns: 1, moves: 0.8 },
  normal: { turns: 0.9, moves: 0.9 },
  hard: { turns: 0.8, moves: 1 },
};

export type TMonster = {
  name: string;
  health: number;
  /** Half the width of its body. */
  radius: number;
  /** Pixels it moves, negative to the left: when it was hit, or after every shot. */
  moveOn: 'hit' | 'turn';
  move: [min: number, max: number];
  hop: number;
  /** Read as pixels per 60th of a second. The first scarecrow's file has none, so it is as fast as the second. */
  speed: number;
};

/** By the name of its art. */
export const MONSTERS: Partial<Record<string, TMonster>> = {
  monster_scarecrow_01: {
    name: 'Bù nhìn yếu đuối',
    health: 100,
    radius: 13,
    moveOn: 'hit',
    move: [-30, 30],
    hop: 10,
    speed: 16,
  },
  monster_scarecrow_02: {
    name: 'Bù nhìn giận dữ',
    health: 150,
    radius: 13,
    moveOn: 'hit',
    move: [-50, 50],
    hop: 10,
    speed: 16,
  },
  monster_scarecrow_03: {
    name: 'Bù nhìn điên',
    health: 200,
    radius: 14,
    moveOn: 'hit',
    move: [-150, 150],
    hop: 15,
    speed: 12,
  },
  monster_scarecrow_04: {
    name: 'Thủ lĩnh bù nhìn',
    health: 1000,
    radius: 18,
    moveOn: 'hit',
    move: [-200, 200],
    hop: 20,
    speed: 10,
  },
  monster_scarecrow_05: {
    name: 'Nông dân chân thật',
    health: 300,
    radius: 16,
    moveOn: 'hit',
    move: [200, 300],
    hop: 0,
    speed: 10,
  },
  monster_scarecrow_06: {
    name: 'Nông dân nổi giận',
    health: 300,
    radius: 16,
    moveOn: 'hit',
    move: [-300, -200],
    hop: 0,
    speed: 10,
  },
  monster_scarecrow_07: {
    name: 'Bù nhìn phát lửa',
    health: 1000,
    radius: 16,
    moveOn: 'hit',
    move: [300, 600],
    hop: 0,
    speed: 5,
  },
  monster_scarecrow_08: {
    name: 'Bù nhìn nổi điên',
    health: 1000,
    radius: 16,
    moveOn: 'hit',
    move: [-600, -300],
    hop: 0,
    speed: 5,
  },
  monster_scarecrow_09: {
    name: 'Tên cầm đầu',
    health: 2500,
    radius: 20,
    moveOn: 'turn',
    move: [-300, 300],
    hop: 300,
    speed: 5,
  },
};

export type TMissionLevel = {
  monsterId: string;
  count: number;
  /** How many of them end the level. */
  goal: number;
  /** Shots, and how many more each player brings. Passing costs none. */
  turns: number;
  extraTurns: number;
};

export type TMission = { mapId: string; levels: TMissionLevel[] };

/** Where the scarecrows of every level start and stay. */
export const MONSTER_RANGE = { min: 600, max: 1400 };

/** The files name map 500, "the forgotten bridge", which the client calls `horrorbeach`. */
export const MISSIONS: Partial<Record<string, TMission>> = {
  scarecrow1: {
    mapId: 'horrorbeach',
    levels: [
      { monsterId: 'monster_scarecrow_01', count: 25, goal: 15, turns: 35, extraTurns: 5 },
      { monsterId: 'monster_scarecrow_02', count: 20, goal: 12, turns: 35, extraTurns: 5 },
      { monsterId: 'monster_scarecrow_03', count: 10, goal: 5, turns: 25, extraTurns: 5 },
      { monsterId: 'monster_scarecrow_04', count: 1, goal: 1, turns: 8, extraTurns: 2 },
    ],
  },
  scarecrow2: {
    mapId: 'horrorbeach',
    levels: [
      { monsterId: 'monster_scarecrow_05', count: 20, goal: 10, turns: 25, extraTurns: 5 },
      { monsterId: 'monster_scarecrow_06', count: 20, goal: 10, turns: 25, extraTurns: 5 },
      { monsterId: 'monster_scarecrow_07', count: 20, goal: 20, turns: 15, extraTurns: 2 },
      { monsterId: 'monster_scarecrow_08', count: 20, goal: 20, turns: 15, extraTurns: 2 },
      { monsterId: 'monster_scarecrow_09', count: 1, goal: 1, turns: 8, extraTurns: 2 },
    ],
  },
};
export const MISSION_IDS = Object.keys(MISSIONS);
