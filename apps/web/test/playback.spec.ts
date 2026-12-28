import { AFTERMATH, type TMatchEvent, type TMatchState } from '@taan/game';
import { beforeEach, describe, expect, it } from 'vitest';

import { createPlayback, samplePath } from '@/pages/match/components/MatchBoard/helpers/playback';

const createUpdate = (events: TMatchEvent[], turn = 1) => {
  const state: TMatchState = {
    mode: 'item',
    mapId: 'one',
    seed: 1,
    turn,
    wind: 0,
    activeId: '1',
    characters: [],
    craters: [],
    boxes: [],
    gauges: { 1: 0, 2: 0 },
  };
  return { state, events, turnEndsAt: 0 };
};
const path = [
  { x: 0, y: 0 },
  { x: 10, y: 0 },
  { x: 10, y: 20 },
];
const walk: TMatchEvent = { type: 'walk', at: 0, id: '1', path, duration: 100 };
const fall: TMatchEvent = { type: 'fall', at: 100, id: '1', x: 10, y: 50, duration: 50 };
const turn: TMatchEvent = { type: 'turn', at: 150, activeId: '2', wind: 0 };

let log: string[] = [];
const createLogged = () =>
  createPlayback({
    onEvent: ({ type }) => log.push(type),
    onProgress: ({ type }, progress) => log.push(`${type} ${progress}`),
    onSettle: (update) => log.push(`settle ${update.state.turn}`),
  });

beforeEach(() => {
  log = [];
});

describe('createPlayback', () => {
  it('shows events in order of time and settles after the last one', () => {
    const playback = createLogged();
    playback.add(createUpdate([turn, fall, walk]));
    playback.advance(50);
    playback.advance(75);
    expect(playback.getRemaining()).toBe(25);
    playback.advance(25);
    expect(log.join(', ')).toBe('walk, walk 0.5, walk 1, fall, fall 0.5, fall 1, turn, settle 1');
    expect(playback.getRemaining()).toBe(0);
  });

  it('finishes everything in one long step, as after the tab was hidden', () => {
    const playback = createLogged();
    playback.add(createUpdate([walk, fall]));
    playback.add(createUpdate([walk], 2));
    playback.advance(200);
    expect(log.join(', ')).toBe('walk, walk 1, fall, fall 1, settle 1, walk, walk 0.5');
  });

  it('settles at once when there is nothing to show', () => {
    const playback = createLogged();
    playback.add(createUpdate([]));
    playback.advance(0);
    expect(log).toEqual(['settle 1']);
  });

  it('leaves time to see an explosion', () => {
    const playback = createLogged();
    const crater = { art: '', x: 0, y: 0, radiusX: 5, radiusY: 5, lift: 0, fade: 0.45 };
    playback.add(createUpdate([{ type: 'explode', at: 100, missile: 0, crater }]));
    playback.advance(100);
    expect(log).toEqual(['explode']);
    expect(playback.getRemaining()).toBe(AFTERMATH);
  });
});

it('samples a path at an even pace', () => {
  expect(samplePath(path, 0.25)).toEqual({ x: 5, y: 0 });
  expect(samplePath(path, 0.75)).toEqual({ x: 10, y: 10 });
  expect(samplePath(path, 1)).toEqual({ x: 10, y: 20 });
  expect(samplePath([], 0.5)).toBeUndefined();
});
