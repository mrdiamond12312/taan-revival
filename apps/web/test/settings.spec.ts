import { expect, it } from 'vitest';

import { getMusicVolume, getSoundVolume, parseSettings } from '@/helpers/settings';

it('keeps what was stored, and nothing that is no setting', () => {
  const defaults = parseSettings(null);
  expect(parseSettings('{"music":9,"isFitted":true}')).toEqual({
    ...defaults,
    music: 9,
    isFitted: true,
  });
  for (const broken of [
    '{"music":99,"sound":"loud","other":1}',
    '{"rulerParts":0,"rulerSteps":2.5}',
    '{',
    'null',
    '3',
  ]) {
    expect(parseSettings(broken)).toEqual(defaults);
  }
});

it('is silent when muted, whatever the slider says', () => {
  const loud = { ...parseSettings(null), music: 10, sound: 10 };
  expect([getMusicVolume(loud), getSoundVolume(loud)]).toEqual([0.6, 1]);
  const muted = { ...loud, isMusicMuted: true, isSoundMuted: true };
  expect([getMusicVolume(muted), getSoundVolume(muted)]).toEqual([0, 0]);
});
