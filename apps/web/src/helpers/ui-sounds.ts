import { getSettings, getSoundVolume } from '@/helpers/settings';
import { getSoundUrl } from '@/services/art/api-services';

/** `ui-*` in the converter, which says what the original plays each of them for. */
const SOUNDS = ['click', 'select', 'list', 'draw', 'open', 'close', 'team'] as const;
type TUiSound = (typeof SOUNDS)[number];

const CONTROLS =
  'button, a, select, [role="menuitem"], [type="checkbox"], [type="radio"], [type="range"]';

const audios = new Map<string, HTMLAudioElement>();
let playing: HTMLAudioElement | undefined;

/** Instead of the one before: a button that opens a window sounds like the window, not like both. */
export const playUiSound = (name: TUiSound): void => {
  const audio = audios.get(name);
  const volume = getSoundVolume(getSettings());
  if (!audio || volume === 0) return;
  playing?.pause();
  playing = audio;
  audio.volume = volume;
  audio.currentTime = 0;
  audio.play().catch(() => undefined);
};

/** Everything that can be clicked, now and later, clicks; `data-sound` names another sound, or `none`. */
export const watchClicks = (): void => {
  for (const name of SOUNDS) {
    const audio = new Audio(getSoundUrl(`ui-${name}.ogg`));
    // Or the first click would be heard late.
    audio.preload = 'auto';
    audios.set(name, audio);
  }
  document.addEventListener(
    'click',
    ({ target }) => {
      const control = target instanceof Element ? target.closest<HTMLElement>(CONTROLS) : null;
      if (!control || control.matches(':disabled')) return;
      const wanted = control.dataset.sound ?? 'click';
      const name = SOUNDS.find((sound) => sound === wanted);
      if (name) playUiSound(name);
    },
    // Before the click does anything, so that a window it opens or closes is heard instead.
    true,
  );
};
