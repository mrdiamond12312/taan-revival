import { expect, it } from 'vitest';

import type { TMatchEvent } from '../src/match';
import { packEvents, unpackEvents } from '../src/packing';

const walk = (path: { x: number; y: number }[]): TMatchEvent => ({
  type: 'walk',
  at: 0,
  id: 'a',
  path,
  duration: 120,
});

it('sends steps instead of points, and nothing else differently', () => {
  const turn: TMatchEvent = { type: 'turn', at: 5, activeId: 'a', wind: 1 };
  const events = [
    walk([
      { x: 836, y: 1740 },
      { x: 835, y: 1739 },
    ]),
    turn,
    walk([]),
  ];
  const packed = packEvents(events);
  expect(packed[0]).toMatchObject({ id: 'a', path: [8360, 17400, -10, -10] });
  expect(unpackEvents(JSON.parse(JSON.stringify(packed)) as typeof packed)).toEqual(events);
});

it('stays within a twentieth of a pixel however long the path is', () => {
  const path = Array.from({ length: 500 }, (_, i) => ({ x: i * 3.14159 - 90, y: i * -0.04 }));
  const [event] = unpackEvents(packEvents([walk(path)]));
  const seen = event && 'path' in event ? event.path : [];
  expect(seen).toHaveLength(500);
  seen.forEach(({ x, y }, index) => {
    expect(Math.abs(x - (path[index]?.x ?? NaN))).toBeLessThanOrEqual(0.0501);
    expect(Math.abs(y - (path[index]?.y ?? NaN))).toBeLessThanOrEqual(0.0501);
  });
});
