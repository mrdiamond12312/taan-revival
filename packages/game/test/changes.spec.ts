import { expect, it } from 'vitest';

import { applyChange, findChange, followMatch } from '../src/changes';
import type { TMatchState } from '../src/match';

/** As the other side gets it. */
const send = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

it.each([
  [
    { a: 1, b: { c: [1, 2] } },
    { a: 1, b: { c: [1, 2] } },
  ],
  [{ a: 1 }, { a: null, b: [] }],
  [{ a: 1, b: { c: 2 } }, { b: { c: undefined, d: 0 } }],
  [{ list: [1, { x: 1 }] }, { list: [1, { x: 2 }, { x: 3 }] }],
  [{ list: [1, 2, 3] }, { list: [1, 3] }],
  [{ list: ['a', null] }, { list: [null, 'b'] }],
  [{ ghost: null }, { ghost: { x: 1 } }],
  [{ ghost: { x: 1 } }, { ghost: null }],
  [{ a: [] }, { a: {} }],
  [
    { list: [{ id: 1 }, { id: 2, x: 1 }, { id: 3 }] },
    { list: [{ id: 2, x: 2 }, { id: 3 }, { id: 1 }] },
  ],
  [{ list: [{ id: 1 }, { id: 2 }, { id: 3 }] }, { list: [{ id: 3 }] }],
  [{ list: [{ id: 1 }] }, { list: [{ id: 2 }, { id: 1, x: 1 }] }],
  [{ list: [{ id: 1 }] }, { list: [{ id: 1 }, { id: 2 }] }],
  [{ list: [{ id: 1 }, { id: 1 }] }, { list: [{ id: 1, x: 1 }] }],
  [{ list: [{ id: 1 }] }, { list: [] }],
  [{ list: [{ id: 1 }, { id: 2 }] }, { list: [{ id: 2 }, 5] }],
  [{ from: 1 }, { from: 2 }],
])('turns %j into %j', (before, after) => {
  const copy = send(before);
  expect(applyChange(send(before), send(findChange(before, after)))).toEqual(send(after));
  expect(before).toEqual(copy);
});

it('sends only what changed', () => {
  const before = {
    turn: 1,
    characters: [
      { id: 'a', x: 1 },
      { id: 'b', x: 2 },
    ],
  };
  const after = {
    turn: 1,
    characters: [
      { id: 'a', x: 1 },
      { id: 'b', x: 3 },
    ],
  };
  expect(findChange(before, after)).toEqual({ characters: { 1: { x: [3] } } });
});

it('does not send again what only moved', () => {
  const [a, b, c] = ['a', 'b', 'c'].map((id) => ({ id, clothes: 'many' }));
  expect(findChange({ all: [a, b, c] }, { all: [b, c, { ...a, x: 1 }] })).toEqual({
    all: { from: [[1, 2, 0]], 2: { x: [1] } },
  });
});

it('follows a match until an update is missed, always to a state of its own', () => {
  const match = { state: { turn: 1 } as TMatchState, version: 4 };
  const same = followMatch(match, { since: 4, version: 5, change: {} });
  expect(same).toEqual({ state: match.state, version: 5 });
  expect(same?.state).not.toBe(match.state);
  // Several at once, one it has already, and one after a gap.
  expect(followMatch(match, { since: 4, version: 7, change: {} })?.version).toBe(7);
  expect(followMatch(match, { since: 2, version: 4, change: { turn: [0] } })).toBe(match);
  expect(followMatch(match, { since: 5, version: 6, change: {} })).toBeUndefined();
  expect(followMatch(null, { since: 0, version: 1, change: {} })).toBeUndefined();
});
