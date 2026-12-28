import type { TCharacter } from '@taan/game';
import { expect, it } from 'vitest';

import { getCardArt } from '@/pages/match/components/MatchBoard/components/MatchResult/helpers/get-card-art';
import {
  getAccuracy,
  getResultGroups,
} from '@/pages/match/components/MatchBoard/components/MatchResult/helpers/get-result-groups';

const make = (id: string, team: 1 | 2, damage = 0): TCharacter => ({
  id,
  name: id,
  team,
  x: 0,
  y: 0,
  facing: 1,
  slope: 0,
  health: 1,
  maxHealth: 1,
  stamina: 0,
  items: [],
  usedItems: [],
  weaponId: 'bee',
  lastWind: 0,
  charge: 0,
  statuses: {},
  score: { kills: 0, damage, assists: 0, shots: 3, hits: 2 },
  hurtBy: [],
});
const characters = [make('a', 1, 5), make('b', 2, 9), make('c', 2, 9), make('d', 1)];

const sum = (groups: ReturnType<typeof getResultGroups>) =>
  groups.map(({ team, isWon, half, characters: members }) => [team, isWon, half, members.length]);

it('puts the winners in the upper half of the result', () => {
  expect(sum(getResultGroups({ characters, winner: 2 }))).toEqual([
    [2, true, 0, 2],
    [1, false, 1, 2],
  ]);
  expect(sum(getResultGroups({ characters, winner: 'draw' }))).toEqual([
    [1, undefined, 0, 2],
    [2, undefined, 1, 2],
  ]);
});

it('shows only players after a mission', () => {
  const mission = { missionId: 'm', difficulty: 'easy', level: 1, turns: 9, turnsLeft: 0 } as const;
  const scarecrow = { ...make('s', 1), monsterId: 'crow' };
  const all = [scarecrow, make('a', 2), make('b', 2)];
  expect(sum(getResultGroups({ characters: all, mission, winner: 2 }))).toEqual([[2, true, 0, 2]]);
  expect(sum(getResultGroups({ characters: all, mission, winner: 1 }))).toEqual([[2, false, 1, 2]]);
});

it('rounds the accuracy down, and has none without a shot', () => {
  expect(getAccuracy({ kills: 0, damage: 0, assists: 0, shots: 3, hits: 2 })).toBe(66);
  expect(getAccuracy({ kills: 0, damage: 0, assists: 0, shots: 0, hits: 0 })).toBe(0);
});

it('shows a larger pile on a card for more gold', () => {
  const piles = [50, 99, 100, 640, 1000, 1200].map((gold) => getCardArt({ exp: 0, gold }));
  expect(piles.map((name) => name.split('-').at(-1))).toEqual([
    '50',
    '50',
    '100',
    '500',
    '1000',
    '1000',
  ]);
  expect(getCardArt({ exp: 1000, gold: 0 })).toBe('result-card-exp');
});
