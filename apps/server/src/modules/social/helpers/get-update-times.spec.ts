import { expect, it } from 'vitest';

import { getUpdateTimes } from '@/modules/social/helpers/get-update-times';

it.each([
  ['2026-12-28T19:59:59Z', '2026-12-27T20:00:00Z', '2026-12-28T20:00:00Z'],
  ['2026-12-28T20:00:00Z', '2026-12-28T20:00:00Z', '2026-12-29T20:00:00Z'],
  ['2026-12-28T23:30:00Z', '2026-12-28T20:00:00Z', '2026-12-29T20:00:00Z'],
])('updates the ranking at 3:00 in Vietnam: %s', (now, last, next) => {
  expect(getUpdateTimes(Date.parse(now))).toEqual({
    last: Date.parse(last),
    next: Date.parse(next),
  });
});
