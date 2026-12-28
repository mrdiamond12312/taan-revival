import { afterEach, expect, it, vi } from 'vitest';

import { createSounds } from '@/pages/match/components/MatchBoard/helpers/createSounds';
import { getSounds } from '@/services/art/api-services';

vi.mock('@/services/art/api-services', () => ({
  getSounds: vi.fn(),
  getSoundUrl: (file: string) => file,
}));

afterEach(() => {
  vi.unstubAllGlobals();
});

it('starts no effect while it catches up with what a hidden tab missed', async () => {
  const start = vi.fn();
  const node = { connect: vi.fn(), start, stop: vi.fn(), gain: { value: 1 } };
  vi.stubGlobal(
    'AudioContext',
    class {
      state = 'running';
      createGain = () => node;
      createBufferSource = () => node;
      decodeAudioData = () => Promise.resolve({});
      resume = () => Promise.resolve();
    },
  );
  vi.stubGlobal('fetch', () => Promise.resolve(new Response('')));
  vi.mocked(getSounds).mockResolvedValue({ effects: { death: 'a.wav', move: 'b.wav' }, music: [] });
  const sounds = await createSounds('jungle', [], () => undefined);
  await sounds.loaded;
  sounds.setVolumes({ music: 0, sound: 1 });

  sounds.setCatchingUp(true);
  sounds.play('death');
  sounds.loop('move', true);
  expect(start).not.toHaveBeenCalled();

  sounds.setCatchingUp(false);
  sounds.play('death');
  sounds.loop('move', true);
  expect(start).toHaveBeenCalledTimes(2);
});
