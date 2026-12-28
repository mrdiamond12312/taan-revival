import { expect, it } from 'vitest';

import {
  getBonuses,
  getLevel,
  getLevelProgress,
  getReward,
  hasMedal,
  MAX_EXP,
  MEDALS,
  type TMatchState,
} from '../src';

const finish = (
  scores: { team: 1 | 2; level?: number; kills?: number; damage?: number; assists?: number }[],
  change: Partial<TMatchState> = {},
) =>
  ({
    winner: 1,
    characters: scores.map(({ team, level, kills = 0, damage = 5, assists = 0 }, index) => ({
      id: String(index),
      team,
      level,
      score: { kills, damage, assists },
    })),
    ...change,
    // Only what counts for the pay.
  }) as unknown as TMatchState;

it('pays what the result screen of the original shows', () => {
  const rows = [
    [1, 75, 1881, 2, 2, 23490],
    [1, 78, 982, 2, 0, 11794],
    [1, 71, 886, 0, 2, 19170],
    [1, 73, 880, 0, 2, 19710],
    [2, 71, 944, 0, 0, -3067],
    [2, 80, 269, 0, 0, -3456],
    [2, 55, 156, 0, 0, 5940],
    [2, 63, 5, 0, 0, 6804],
  ] as const;
  const state = finish(
    rows.map(([team, level, damage, kills, assists]) => ({ team, level, damage, kills, assists })),
  );
  expect(state.characters.map(({ id }) => getReward(state, id))).toEqual(
    rows.map(([team, , , , , exp]) => ({ exp, gold: team === 1 ? 400 : 200 })),
  );
  const medals = state.characters.map((character) =>
    MEDALS.filter((medal) => hasMedal(state, character, medal)),
  );
  expect(medals.slice(0, 5)).toEqual([
    ['damage', 'kills', 'assists'],
    ['kills'],
    ['assists'],
    ['assists'],
    [],
  ]);
});

it('pays more the more players there are', () => {
  const win = (size: number) => {
    const others = Array.from(
      { length: size * 2 - 1 },
      (_, i) => ({ team: i < size ? 2 : 1 }) as const,
    );
    return getReward(finish([{ team: 1, level: 35, damage: 9 }, ...others]), '0').exp;
  };
  // The user won about 3000 against one.
  expect([1, 2, 3, 4].map(win)).toEqual([2911, 3704, 4498, 5292]);
});

it('pays nobody unknown, nor while the match runs, and a draw as a loss', () => {
  const players = [{ team: 1 as const, level: 10 }];
  const nothing = { exp: 0, gold: 0 };
  expect(getReward(finish(players), 'stranger')).toEqual(nothing);
  expect(getReward(finish(players, { winner: undefined }), '0')).toEqual(nothing);
  expect(getReward(finish(players, { winner: 'draw' }), '0')).toEqual({ exp: 616, gold: 200 });
});

it('takes more for a loss from the higher levels, and less from who earned medals', () => {
  const lose = (level: number, score = {}) =>
    getReward(
      finish([
        { team: 1, damage: 9 },
        { team: 2, level, ...score },
      ]),
      '1',
    ).exp;
  expect(
    [70, 71, 80, 81, 90, 91].map((level) => Math.round(lose(level) / level / 1.08 / 0.55)),
  ).toEqual([100, -40, -40, -60, -60, -100]);
  expect(lose(100, { kills: 2 })).toBe(-4752);
  expect(lose(100, { assists: 1 })).toBeCloseTo(0);
});

it('teaches nothing to those who leave, walk to their death or hurt nobody', () => {
  const pay = (level: number, winner: 1 | 2, change: object, damage = 5) => {
    const state = finish([{ team: 1, level, damage, assists: 1 }, { team: 2 }], { winner });
    Object.assign(state.characters[0] ?? {}, change);
    return getReward(state, '0');
  };
  expect(pay(10, 1, { ghost: null })).toEqual({ exp: 0, gold: 0 });
  expect(pay(10, 2, { ghost: null })).toEqual({ exp: 0, gold: 0 });
  expect(pay(75, 1, { ghost: null })).toEqual({ exp: 0, gold: 0 });
  // No medal makes this smaller for whoever left.
  expect(pay(75, 2, { ghost: null })).toEqual({ exp: -1782, gold: 0 });
  expect(pay(10, 1, { isSuicide: true })).toEqual({ exp: 0, gold: 400 });
  expect(pay(10, 1, {}, 0)).toEqual({ exp: 0, gold: 400 });
});

it('gives the medal for damage to the best who stayed', () => {
  const state = finish([
    { team: 1, damage: 9 },
    { team: 2, damage: 5 },
  ]);
  const [first, second] = state.characters;
  if (!first || !second) throw new Error('Someone is missing');
  expect(hasMedal(state, second, 'damage')).toBe(false);
  first.ghost = null;
  expect(hasMedal(state, second, 'damage')).toBe(true);
});

it('pays for each friend of the same team who stayed', () => {
  const state = finish([{ team: 1 }, { team: 1 }, { team: 1 }, { team: 2 }], {
    friendships: [
      ['0', '1'],
      ['2', '0'],
      ['0', '3'],
    ],
  });
  const pay = () => state.characters.map((character) => getBonuses(state, character).friends);
  const [none, one, two] = [0, 1, 2].map((n) => ({ exp: n * 10, gold: n * 30 }));
  expect(pay()).toEqual([two, one, one, none]);
  expect(getReward(state, '1')).toEqual({ exp: 116, gold: 430 });
  if (state.characters[2]) state.characters[2].ghost = null;
  expect(pay()[0]).toEqual(one);
});

it('adds bracelets and a super room to the pay, but never to a loss of experience', () => {
  const players = [80, 10].map((level) => ({ team: 2 as const, level }));
  const state = finish(players, { isSuper: true });
  for (const character of state.characters) character.abilities = [{ type: 100, value: 10 }];
  expect(getReward(state, '0')).toEqual({ exp: -950, gold: 220 });
  expect(getReward(state, '1')).toEqual({ exp: 713 + 71 + 71, gold: 220 });
});

it('pays missions by their difficulty, and a quarter when lost', () => {
  const mission = {
    missionId: 'scarecrow1',
    difficulty: 'normal',
    level: 1,
    turns: 1,
    turnsLeft: 0,
  };
  const players = [{ team: 2 as const, damage: 5000 }];
  const master = [{ team: 2 as const, damage: 5000, level: 70 }];
  const change = { mission } as Partial<TMatchState>;
  expect(getReward(finish(players, { ...change, winner: 2 }), '0')).toEqual({ exp: 50, gold: 75 });
  expect(getReward(finish(players, { ...change, winner: 1 }), '0')).toEqual({ exp: 12, gold: 18 });
  expect(getReward(finish(master, { ...change, winner: 2 }), '0')).toEqual({ exp: 0, gold: 75 });
});

it('finds the level for the experience', () => {
  expect([0, 299, 300, 790, 791, 17_519_998, 17_519_999].map(getLevel)).toEqual([
    1, 1, 2, 2, 3, 108, 109,
  ]);
  expect(getLevelProgress(150)).toEqual({ level: 1, progress: 0.5 });
  expect(MAX_EXP).toBe(18_063_236);
  expect(getLevelProgress(MAX_EXP)).toEqual({ level: 109, progress: 1 });
});

it('pays more for soul points, but never makes a loss of experience larger', () => {
  const players = [10, 80].map((level) => ({ team: 2 as const, level }));
  const soulBonuses = { 0: { exp: true, gold: false }, 1: { exp: true, gold: true } };
  const state = finish(players, { soulBonuses });
  const plain = finish(players);
  const [won, lost] = [getReward(plain, '0'), getReward(plain, '1')];
  expect(getReward(state, '0')).toEqual({ ...won, exp: Math.floor(won.exp * 1.2) });
  expect(getReward(state, '1')).toEqual({ ...lost, gold: lost.gold * 3 });
});
