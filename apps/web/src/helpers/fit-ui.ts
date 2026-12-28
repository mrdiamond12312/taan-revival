import { getSettings, watchSettings } from '@/helpers/settings';

/** What the original's screens were drawn for. */
export const SCREEN = { width: 1024, height: 768 };
/** Of the ruler under a match. `MatchBoard` has it in a class too. */
export const RULER_HEIGHT = 32;

/**
 * Keeps `--ui-scale` at 1, as the original's window never changes its size and players measure
 * distances on it, unless the player wants it as large as the window. A window too small for a
 * whole screen always gets a smaller one. `--ruler-scale` is the same, with room for the ruler.
 */
export const fitUi = () => {
  const update = () => {
    const getScale = (height: number) => {
      const fitting = Math.min(window.innerWidth / SCREEN.width, window.innerHeight / height);
      return String(getSettings().isFitted ? fitting : Math.min(1, fitting));
    };
    const { style } = document.documentElement;
    style.setProperty('--ui-scale', getScale(SCREEN.height));
    style.setProperty('--ruler-scale', getScale(SCREEN.height + RULER_HEIGHT));
  };
  update();
  window.addEventListener('resize', update);
  watchSettings(update);
};
