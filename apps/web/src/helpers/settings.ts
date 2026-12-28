const SETTINGS_KEY = 'settings';
/** The original's sliders have this many steps. */
export const MAX_STEP = 10;

const DEFAULTS = {
  /** Every screen as large as the window allows, instead of the original's own size. */
  isFitted: false,
  music: 5,
  isMusicMuted: false,
  sound: 8,
  isSoundMuted: false,
  scrollSpeed: 5,
  isRulerShown: true,
  /** How many parts the ruler divides the screen into, and how many steps each of them has. */
  rulerParts: 10,
  rulerSteps: 2,
};
export type TSettings = typeof DEFAULTS;

export const MAX_RULER_PARTS = 50;
const LIMITS: Partial<Record<string, [min: number, max: number]>> = {
  rulerParts: [1, MAX_RULER_PARTS],
  rulerSteps: [1, 10],
};

const listeners = new Set<() => void>();

/** Whatever was stored that is no setting, or not of its kind, is left out. */
export const parseSettings = (stored: string | null): TSettings => {
  let known: unknown;
  try {
    known = JSON.parse(stored ?? '{}');
  } catch {
    return DEFAULTS;
  }
  if (typeof known !== 'object' || known === null) return DEFAULTS;
  const valid = Object.entries(known).filter(([key, value]: [string, unknown]) => {
    if (!(key in DEFAULTS) || typeof value !== typeof DEFAULTS[key as keyof TSettings])
      return false;
    const [min, max] = LIMITS[key] ?? [0, MAX_STEP];
    return typeof value !== 'number' || (Number.isInteger(value) && value >= min && value <= max);
  });
  return { ...DEFAULTS, ...Object.fromEntries(valid) };
};

let settings =
  typeof localStorage === 'undefined'
    ? DEFAULTS
    : parseSettings(localStorage.getItem(SETTINGS_KEY));

export const getSettings = (): TSettings => settings;
export const changeSettings = (change: Partial<TSettings>): void => {
  settings = { ...settings, ...change };
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  for (const listener of listeners) listener();
};
export const watchSettings = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

/** From 0 to 1. At the middle it is as loud as the music always was. */
export const getMusicVolume = ({ music, isMusicMuted }: TSettings): number =>
  isMusicMuted ? 0 : (music / MAX_STEP) * 0.6;
export const getSoundVolume = ({ sound, isSoundMuted }: TSettings): number =>
  isSoundMuted ? 0 : sound / MAX_STEP;
