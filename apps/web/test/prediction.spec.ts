import { applyAction, createMatch, TERRAIN, type TMatchAction, type TTerrain } from '@taan/game';
import { beforeEach, describe, expect, it } from 'vitest';

import { createControls } from '@/pages/match/components/MatchBoard/helpers/controls';
import { createPrediction } from '@/pages/match/components/MatchBoard/helpers/createPrediction';
import { createPlayback } from '@/pages/match/components/MatchBoard/helpers/playback';
import type { TMatchUpdate } from '@/services/session/services';

const width = 400;
const height = 200;
const FLOOR = 100;
/** Level ground, that ends at the right in a drop off the map. */
const terrain: TTerrain = { width, height, cells: new Uint8Array(width * height) };
for (let y = FLOOR; y < height; y++) {
  terrain.cells.fill(TERRAIN.SOLID, y * width, y * width + 300);
}
const walk = (distance: number, direction: -1 | 1 = 1): TMatchAction => ({
  type: 'move',
  direction,
  distance,
});

let server: TMatchUpdate;
let me: string;
let prediction: ReturnType<typeof createPrediction>;
const answer = (action: TMatchAction): TMatchUpdate => {
  const result = applyAction(server.state, terrain, action);
  if (!result.ok) throw new Error(result.reason);
  server = { ...server, state: result.state, events: result.events };
  return server;
};
const getX = (update?: TMatchUpdate) => update?.state.characters.find(({ id }) => id === me)?.x;

beforeEach(() => {
  const spawns = [
    { x: 200, y: FLOOR },
    { x: 280, y: FLOOR },
  ];
  const players = ([1, 2] as const).map((team) => ({
    id: `p${team}`,
    name: '',
    team,
    weaponId: 'cannon',
  }));
  const state = createMatch({
    mode: 'item',
    mapId: 'one',
    seed: 1,
    terrain,
    spawns: spawns as Parameters<typeof createMatch>[0]['spawns'],
    players,
  });
  me = state.activeId;
  server = { state, events: [], turnEndsAt: 0 };
  prediction = createPrediction(me, () => terrain);
  prediction.receive(server);
});

describe('createPrediction', () => {
  it('walks at once, and has nothing left to show when the server agrees', () => {
    const start = getX(server) ?? 0;
    const steps = [walk(0, -1), walk(6, -1), walk(6, -1)];
    const shown = steps.map((step) => prediction.predict(step)?.update);
    expect(shown.map(getX)).toEqual([start, start - 6, start - 12]);
    for (const step of steps) expect(prediction.receive(answer(step))).toBeUndefined();
    expect(prediction.reject()).toBeUndefined();
  });

  it('keeps the steps still on their way when something else happens', () => {
    prediction.predict(walk(6, -1));
    const last = prediction.predict(walk(6, -1));
    answer(walk(6, -1));
    const wind = server.state.wind + 1;
    server = { ...server, state: { ...server.state, wind } };
    const news = prediction.receive(server);
    expect(news?.state.wind).toBe(wind);
    expect(news?.events).toEqual([]);
    expect(getX(news)).toBe(getX(last?.update));
    expect(prediction.receive(answer(walk(6, -1)))).toBeUndefined();
  });

  it('gives way to the server when it says something else', () => {
    prediction.predict(walk(6, -1));
    const other = answer(walk(3, -1));
    expect(prediction.receive(other)).toBe(other);
    expect(prediction.reject()).toBeUndefined();

    prediction.predict(walk(6, -1));
    const passed = answer({ type: 'pass' });
    expect(prediction.receive(passed)).toBe(passed);
    expect(prediction.predict(walk(6, -1))).toBeUndefined();
  });

  it('goes back when the server refuses', () => {
    prediction.predict(walk(6, -1));
    expect(getX(prediction.reject())).toBe(getX(server));
  });

  it('says that nothing changes when nobody can go on, and leaves a deadly fall to the server', () => {
    prediction.predict(walk(0, 1));
    expect(prediction.predict(walk(0, 1))?.isChange).toBe(false);
    const characters = server.state.characters.map((c) => (c.id === me ? { ...c, x: 298 } : c));
    server = { ...server, state: { ...server.state, characters } };
    prediction.receive(server);
    expect(prediction.predict(walk(6))).toBeUndefined();
  });

  it('walks as smoothly with a slow server, stops with the key, and ends where the server says', () => {
    const FRAME = 16;
    const DELAY = 300;
    let time = 0;
    let shown = getX(server) ?? 0;
    const start = shown;
    const onTheirWay: { at: number; action: TMatchAction }[] = [];
    const playback = createPlayback({
      onEvent: () => undefined,
      onProgress: () => undefined,
      onSettle: (update) => {
        shown = getX(update) ?? 0;
      },
    });
    const play = (update: TMatchUpdate) => {
      controls.sync(update.state, update.events);
      playback.add(update);
    };
    const controls = createControls({
      playerId: me,
      act: (action) => {
        onTheirWay.push({ at: time + DELAY, action });
        const predicted = prediction.predict(action);
        if (predicted) play(predicted.update);
      },
      onCharge: () => undefined,
    });
    controls.sync(server.state, []);
    controls.settle(server.state);
    const direction = controls.getAim()?.facing === 1 ? -1 : 1;
    const run = (duration: number) => {
      for (const end = time + duration; time < end; time += FRAME) {
        while ((onTheirWay[0]?.at ?? Infinity) <= time) {
          const [next] = onTheirWay.splice(0, 1);
          const news = next && prediction.receive(answer(next.action));
          if (news) play(news);
        }
        playback.advance(FRAME);
        controls.update(FRAME, Math.max(0, playback.getRemaining()));
      }
    };
    controls.press(direction === 1 ? 'right' : 'left');
    run(1000);
    const walked = Math.abs(shown - start);
    // 50 pixels a second, but for the delay before a held key walks and the step under way.
    expect(walked).toBeGreaterThanOrEqual(34);
    controls.release(direction === 1 ? 'right' : 'left');
    run(1000);
    expect(Math.abs(shown - start) - walked).toBeLessThanOrEqual(12);
    expect(onTheirWay).toEqual([]);
    expect(shown).toBe(getX(server));
  });
});
