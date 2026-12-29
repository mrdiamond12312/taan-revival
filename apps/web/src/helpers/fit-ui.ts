import { getSettings, watchSettings } from '@/helpers/settings';

/** What the original's screens were drawn for. */
export const SCREEN = { width: 1024, height: 768 };
/** Of the ruler under a match. `MatchBoard` has it in a class too. */
export const RULER_HEIGHT = 32;
/** On a phone a match shows at least this much of its height, ruler included: the messenger fits in. */
const LEAST_HEIGHT = 512;

/** Of the arrows for fingers. `TouchControls` has it in a class too. */
const PAD_SIZE = 144;
/** Of the original's lower panel, with some air above it. */
const PANEL_HEIGHT = 136;

type TMatchSpace = {
  width: number;
  height: number;
  rulerHeight: number;
  /** Larger buttons and words count for more there than the sky and the depths. */
  isTouch: boolean;
  maxScale: number;
};
/** How large a match is drawn, and how much of the original's height it shows. Never less of its
 * width: players measure distances on it. */
export const fitMatch = ({ width, height, rulerHeight, isTouch, maxScale }: TMatchSpace) => {
  const needed = isTouch ? LEAST_HEIGHT : SCREEN.height + rulerHeight;
  const scale = Math.min(maxScale, width / SCREEN.width, height / needed);
  return { scale, height: Math.min(SCREEN.height, Math.round(height / scale - rulerHeight)) };
};

/** How far the controls for fingers are above the lower end of the match, without its ruler: in the
 * empty space under it all where they fit in, and over the map otherwise, just above the panel. */
export const placeControls = (
  match: ReturnType<typeof fitMatch>,
  windowHeight: number,
  rulerHeight: number,
) => {
  const ruler = rulerHeight * match.scale;
  const space = (windowHeight - ruler - match.height * match.scale) / 2;
  return space >= PAD_SIZE ? (space - PAD_SIZE) / 2 - ruler : space + PANEL_HEIGHT * match.scale;
};

/**
 * Keeps `--ui-scale` at 1, as the original's window never changes its size and players measure
 * distances on it, unless the player wants it as large as the window. A window too small for a
 * whole screen always gets a smaller one. `--ruler-scale` is the same, with room for the ruler.
 * `--match-scale` and `--match-height` are for the match itself, `--touch-bottom` for its controls.
 */
export const fitUi = () => {
  const touch = window.matchMedia('(pointer: coarse)');
  const update = () => {
    const getScale = (height: number) => {
      const fitting = Math.min(window.innerWidth / SCREEN.width, window.innerHeight / height);
      return String(getSettings().isFitted ? fitting : Math.min(1, fitting));
    };
    const { style } = document.documentElement;
    style.setProperty('--ui-scale', getScale(SCREEN.height));
    style.setProperty('--ruler-scale', getScale(SCREEN.height + RULER_HEIGHT));
    const { isFitted, isRulerShown } = getSettings();
    const rulerHeight = isRulerShown ? RULER_HEIGHT : 0;
    const match = fitMatch({
      width: window.innerWidth,
      height: window.innerHeight,
      rulerHeight,
      isTouch: touch.matches,
      maxScale: isFitted ? Infinity : 1,
    });
    style.setProperty('--match-scale', String(match.scale));
    style.setProperty('--match-height', `${match.height}px`);
    const bottom = placeControls(match, window.innerHeight, rulerHeight);
    style.setProperty('--touch-bottom', `${bottom}px`);
  };
  update();
  window.addEventListener('resize', update);
  touch.addEventListener('change', update);
  watchSettings(update);
};
