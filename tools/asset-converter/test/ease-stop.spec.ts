import { describe, expect, it } from 'vitest';

import { easeStop } from '../src/ease-stop';

describe('easeStop', () => {
  it('slows down to the same angle without a jump in speed', () => {
    const keys = easeStop([
      { at: 0, value: 0 },
      { at: 2000, value: 3600 },
      { at: 20_000, value: 3600 },
    ]);
    const speeds = keys
      .slice(1)
      .map(({ at, value }, i) => (value - (keys[i]?.value ?? 0)) / (at - (keys[i]?.at ?? 0)));
    expect(speeds[0]).toBeCloseTo(1.8);
    expect(speeds.every((speed, i) => i === 0 || speed <= (speeds[i - 1] ?? 0))).toBe(true);
    expect(speeds.at(-2)).toBeLessThan(0.2);
    expect(keys.find(({ value }) => value === 3600)?.at).toBe(3000);
  });

  it('leaves a turn alone that never stops', () => {
    const keys = [
      { at: 0, value: 0 },
      { at: 100, value: 360 },
    ];
    expect(easeStop(keys)).toEqual(keys);
  });
});
