import { afterEach, expect, it, vi } from 'vitest';

import { changeSettings } from '@/helpers/settings';
import { playUiSound, watchClicks } from '@/helpers/ui-sounds';

vi.mock('@/services/art/api-services', () => ({ getSoundUrl: (file: string) => file }));

afterEach(() => {
  vi.unstubAllGlobals();
});

it('plays one sound for each click, and that of a window instead of the click', () => {
  const log: string[] = [];
  class FakeAudio {
    constructor(private file: string) {}
    play = () => {
      log.push(this.file);
      return Promise.resolve();
    };
    pause = () => log.push(`stop ${this.file}`);
  }
  class FakeElement {
    constructor(
      private isControl: boolean,
      private isDisabled = false,
      public dataset: { sound?: string } = {},
    ) {}
    closest = () => (this.isControl ? this : null);
    matches = () => this.isDisabled;
  }
  let click: (event: { target: unknown }) => void = () => undefined;
  vi.stubGlobal('Audio', FakeAudio);
  vi.stubGlobal('Element', FakeElement);
  vi.stubGlobal('localStorage', { setItem: () => undefined });
  vi.stubGlobal('document', {
    addEventListener: (_name: string, listener: typeof click) => {
      click = listener;
    },
  });
  watchClicks();

  click({ target: new FakeElement(false) });
  click({ target: new FakeElement(true, true) });
  click({ target: new FakeElement(true, false, { sound: 'none' }) });
  expect(log).toEqual([]);

  click({ target: new FakeElement(true) });
  playUiSound('open');
  click({ target: new FakeElement(true, false, { sound: 'draw' }) });
  expect(log).toEqual([
    'ui-click.ogg',
    'stop ui-click.ogg',
    'ui-open.ogg',
    'stop ui-open.ogg',
    'ui-draw.ogg',
  ]);

  changeSettings({ isSoundMuted: true });
  click({ target: new FakeElement(true) });
  expect(log).toHaveLength(5);
});
