import type { TCurl } from './curl';
import { ABILITY, sumAbility, type TAbility } from './equipment';
import type { TCharacter, TCrater } from './match';
import { WALK_SPEED } from './movement';

type THole = Omit<TCrater, 'x' | 'y' | 'art'>;

/**
 * One missile of a volley: degrees off the aim, milliseconds after `WINDUP`, the force it has
 * more than the others, as a share of the full one, and the health it takes on a direct hit, out of `MAX_HEALTH`.
 */
export type TLaunch = {
  offset: number;
  delay: number;
  extraPower: number;
  damage: number;
  /** Circles around its way, starting from here, in radians. */
  phase?: number;
  /** Swings across its way: pixels to each side, swings per second, and radians to start from. */
  wave?: { size: number; speed: number; phase: number };
  /** Milliseconds it stops at the top on top of the weapon's `hang`. */
  hold?: number;
  /** For a missile unlike the weapon's others: its hole, and by `art` how it looks. */
  crater?: Omit<TCrater, 'x' | 'y'>;
};

/** How it springs off the ground, before it explodes on the next touch, or on whoever it meets. */
export type TBounce = {
  most: number;
  /** Milliseconds after the first touch at which it explodes wherever it is. */
  fuse: number;
  /** What is left of its speed away from the ground, and along it. */
  up: number;
  along: number;
};

export type TWeapon = {
  /** The folder name in the original client. */
  id: string;
  name: string;
  /** How much the wind moves it, compared with most weapons. */
  windFactor: number;
  /** How many times faster than others it flies along the same arc, by the original's table. */
  pace?: number;
  /** The lowest and the highest shot, in degrees above the ground its owner stands on. */
  elevations: readonly [number, number];
  /** Milliseconds its owner can walk in a turn. */
  walkTime: number;
  /** What share of a hit reaches its owner. */
  hurtShare: number;
  /** What share of its own hits its owner takes, on top of that. */
  selfShare?: number;
  /** What it does to the damage to be in the air for so many seconds; the last that is reached counts. */
  flightShares?: readonly { from: number; share: number }[];
  /** Or it weakens evenly in the air, down to `share` after so many seconds. */
  flightFade?: { seconds: number; share: number };
  /** Damage reaches a little farther than the hole; see `getCloseness`. */
  crater: THole;
  powerCrater: THole;
  specialCrater: THole;
  volley: readonly TLaunch[];
  /** With the item for it. */
  powerVolley: readonly TLaunch[];
  specialVolley: readonly TLaunch[];
  /** The wind turns it around, more the stronger it is; see `curl.ts`. */
  curl?: TCurl;
  /** At the top of its way it stops for so many milliseconds, then falls straight down. */
  hang?: number;
  bounce?: TBounce;
  /** Items for more damage make its holes larger instead. */
  isDigger?: boolean;
  /** Special shots turn to the nearest enemy at the top of their way. */
  isSpecialHoming?: boolean;
  /** What it leaves on whoever it hits; see `statuses.ts`. */
  inflicts?: 'poison' | 'stun' | 'freeze';
};

/** Pixels per second squared. This and the full speed are the original's, the same for every weapon. */
export const GRAVITY = 800;
/**
 * Pixels per second at full power, so 5000 pixels at 45 degrees on level ground. Players' tables of
 * angle, power and distance agree with it (see `shot-table.spec.ts`).
 */
export const FULL_SPEED = 2000;

/** The wind goes from -5 (left) to 5 (right), in tenths. */
export const MAX_WIND = 5;
/**
 * Pixels per second squared for a wind of 1. Measured in a video of the original: the bullets of a
 * gun, 60 ms apart in a wind of 3.3, gave 29.8 +- 0.5, and 802 +- 3 for the gravity.
 */
const WIND_PUSH = 30;

/** Pixels per second squared. */
export const getWindPush = ({ windFactor }: Pick<TWeapon, 'windFactor'>, wind: number): number =>
  WIND_PUSH * wind * windFactor;

/**
 * The lowest and the highest shot, in degrees above the horizon on the side the shooter looks
 * to. On a slope they can be below 0 or above 90.
 */
export const getElevations = (
  { elevations: [lowest, highest] }: TWeapon,
  slope: number,
  facing: 1 | -1,
  abilities: readonly TAbility[] = [],
): [number, number] => [
  lowest - sumAbility(abilities, ABILITY.lowestAngle) + slope * facing,
  highest + sumAbility(abilities, ABILITY.highestAngle) + slope * facing,
];

/**
 * In front of the feet and above them, on level ground: 37 pixels at 45 degrees. Shots start on whole
 * pixels. The original client's own numbers, see `original-shots.spec.ts`.
 */
const MUZZLE = { ahead: 37 * Math.SQRT1_2, above: 37 * Math.SQRT1_2 };

/** Where shots start and aims are measured from: it turns with the body on a slope. */
export const getMuzzle = ({
  x,
  y,
  facing,
  slope,
}: Pick<TCharacter, 'x' | 'y' | 'facing' | 'slope'>): { x: number; y: number } => {
  const radians = (slope * Math.PI) / 180;
  const ahead = MUZZLE.ahead * facing;
  return {
    x: Math.round(x + ahead * Math.cos(radians) - MUZZLE.above * Math.sin(radians)),
    y: Math.round(y - ahead * Math.sin(radians) - MUZZLE.above * Math.cos(radians)),
  };
};

/** Without a picture of its damage in the original, `fade` is that of most weapons. */
const hole = (radiusX: number, radiusY: number, lift: number, fade = 0.45): THole => ({
  radiusX,
  radiusY,
  lift,
  fade,
});

const bubbles = (...size: Parameters<typeof hole>): THole => ({
  ...hole(...size),
  shape: 'bubbles',
});
/** With a flat floor, and as deep as a regular one, as the user wants it for the bricks. */
const hexagon = (radius: number, lift: number): THole => ({
  ...hole(radius, Math.round((radius * Math.sqrt(3)) / 2), lift),
  shape: 'hexagon',
});

const launch = (damage: number, offset = 0, delay = 0, extraPower = 0): TLaunch => ({
  offset,
  delay,
  extraPower,
  damage,
});
const one = (damage: number): TLaunch[] => [launch(damage)];

/** One behind the other on the same way. */
const stream = (pause: number, start: number, damages: number[]): TLaunch[] =>
  damages.map((damage, index) => launch(damage, 0, start + index * pause));

/**
 * One of a spread, by its row in the original's table: radians down, and pixels per second it is faster.
 * Measured in the original with the dragon and the special shot of the dynamite.
 */
const stray = (damage: number, down: number, faster: number, delay: number): TLaunch =>
  launch(damage, (-down * 180) / Math.PI, delay, faster / FULL_SPEED);

/** Of the dragon, whose lower ones are a little faster. */
const pair = (down: number, delay: number, laterDelay = delay): TLaunch[] => [
  stray(220, -down, -down * 2000, delay),
  stray(220, down, down * 2000, laterDelay),
];

/** By the number of the missile in the original: two that only come first, the main one, two small. */
const FANS = [
  { damage: 60, crater: { ...hole(61, 39, 11), art: 'fan-0' } },
  { damage: 60, crater: { ...hole(55, 35, 10), art: 'fan-1' } },
  { damage: 100, crater: { ...hole(49, 31, 9), art: 'fan-2' } },
  { damage: 60, crater: { ...hole(38, 24, 7), art: 'fan-3' } },
  { damage: 30, crater: { ...hole(28, 18, 5), art: 'fan-4' } },
];
const streamFans = (first: number): TLaunch[] =>
  FANS.slice(first).map((fan, index) => ({ ...launch(fan.damage, 0, (index - 1) * 30), ...fan }));

const SCATTERED = [
  launch(70),
  stray(70, -0.075, 60, 30),
  stray(70, -0.05, -30, -60),
  stray(70, -0.015, 45, 90),
  stray(70, 0.015, -45, -90),
  stray(70, 0.05, 30, 60),
  stray(70, 0.075, -60, -30),
];

const WAVING = [0, Math.PI / 2].map((phase) => ({
  ...launch(145),
  wave: { size: 30, speed: 2, phase },
}));

const CIRCLING = [0, 1, 2].map((third) => ({ ...launch(130), phase: (third * 2 * Math.PI) / 3 }));

/*
 * In the original's order, but for the boomerang, the tetris gun and the marbles. The numbers are its own, from its table of weapons `DataSub/data05.0m`,
 * except for:
 * - the holes, from `wa_<id>_0.0m`, for POWER shots `wa_<id>_1.0m` and for special ones
 *   `wa_<id>_2.0m`, or the pictures of the explosions;
 * - that `selfShare` is about the owner, which is a guess.
 */
export const WEAPONS: readonly TWeapon[] = [
  {
    id: 'cannon',
    name: 'Đại bác',
    windFactor: 1,
    elevations: [25, 55],
    walkTime: 2500,
    hurtShare: 1.01,
    crater: hole(85, 62, 22, 0.25),
    powerCrater: hole(91, 67, 24, 0.3),
    specialCrater: hole(95, 68, 35, 0.3),
    volley: one(165),
    powerVolley: one(215),
    specialVolley: one(265),
  },
  {
    id: 'dynamite',
    name: 'Pháo',
    windFactor: 1,
    elevations: [20, 55],
    walkTime: 3000,
    hurtShare: 0.92,
    crater: hole(75, 50, 10, 0.35),
    powerCrater: hole(76, 55, 10, 0.35),
    specialCrater: hole(50, 40, 8, 0.35),
    volley: one(180),
    powerVolley: one(200),
    specialVolley: SCATTERED,
  },
  {
    id: 'gun',
    name: 'Súng',
    windFactor: 1,
    elevations: [20, 45],
    walkTime: 3000,
    hurtShare: 0.9,
    crater: hole(65, 50, 16, 0.6),
    powerCrater: hole(65, 55, 18),
    specialCrater: hole(45, 45, 12, 0.35),
    volley: one(190),
    powerVolley: one(210),
    specialVolley: stream(60, 0, [110, 110, 110, 110]),
  },
  {
    id: 'crossbow',
    name: 'Cung',
    windFactor: 1.25,
    pace: 1.2,
    elevations: [35, 65],
    walkTime: 4000,
    hurtShare: 0.94,
    crater: hole(45, 40, 11, 0.8),
    powerCrater: hole(60, 51, 14),
    specialCrater: hole(70, 60, 18, 0.1),
    volley: one(230),
    powerVolley: one(230),
    specialVolley: one(200),
    isSpecialHoming: true,
  },
  {
    id: 'paper',
    name: 'Máy bay giấy',
    windFactor: 1.5,
    pace: 0.85,
    elevations: [25, 65],
    walkTime: 5000,
    hurtShare: 0.99,
    crater: hole(65, 45, 9, 0.7),
    powerCrater: hole(74, 54, 10, 0.65),
    specialCrater: hole(50, 50, 11, 0.7),
    volley: one(220),
    powerVolley: one(230),
    specialVolley: [{ ...launch(300), wave: { size: 10, speed: 1, phase: 0 } }],
  },
  {
    id: 'hammer',
    name: 'Búa đá',
    windFactor: 0.6,
    pace: 0.85,
    elevations: [30, 50],
    walkTime: 4500,
    hurtShare: 0.9,
    crater: hole(70, 45, 9, 0.6),
    powerCrater: hole(75, 44, 9, 0.55),
    specialCrater: hole(80, 50, 10, 0.6),
    volley: one(160),
    powerVolley: one(180),
    specialVolley: one(200),
    selfShare: 0.5,
    inflicts: 'stun',
  },
  {
    id: 'fan',
    name: 'Quạt giấy',
    windFactor: 1.1,
    elevations: [25, 65],
    walkTime: 3000,
    hurtShare: 0.94,
    crater: hole(49, 31, 9),
    powerCrater: hole(49, 31, 9),
    specialCrater: hole(49, 31, 9),
    volley: streamFans(2),
    powerVolley: streamFans(1),
    specialVolley: streamFans(0),
  },
  {
    id: 'flyingdagger',
    name: 'Phi tiêu',
    windFactor: 0.8,
    pace: 1.2,
    elevations: [10, 40],
    walkTime: 4000,
    hurtShare: 0.94,
    crater: hole(65, 50, 14, 0.6),
    powerCrater: hole(55, 45, 8),
    specialCrater: hole(55, 45, 12),
    volley: one(190),
    powerVolley: WAVING,
    specialVolley: CIRCLING,
  },
  {
    id: 'bee',
    name: 'Ong chiến',
    windFactor: 1,
    pace: 0.95,
    elevations: [35, 65],
    walkTime: 2500,
    hurtShare: 0.96,
    crater: hole(60, 35, 7, 0.65),
    powerCrater: hole(63, 40, 8, 0.55),
    specialCrater: hole(75, 60, 12, 0.6),
    volley: one(133),
    powerVolley: one(143),
    specialVolley: one(170),
    flightShares: [
      { from: 1, share: 1.25 },
      { from: 2, share: 1.5 },
      { from: 3, share: 1.75 },
    ],
  },
  {
    id: 'fish',
    name: 'Hồ cá',
    windFactor: 1,
    elevations: [30, 50],
    walkTime: 3500,
    hurtShare: 0.96,
    crater: hole(58, 45, 8, 0.4),
    powerCrater: hole(67, 59, 5, 0.5),
    specialCrater: hole(65, 56, 7, 0.4),
    volley: one(190),
    powerVolley: one(220),
    specialVolley: one(240),
    inflicts: 'freeze',
  },
  {
    id: 'thunder',
    name: 'Sét',
    windFactor: 1,
    elevations: [5, 40],
    walkTime: 6000,
    hurtShare: 0.94,
    crater: hole(50, 35, 7, 0.5),
    powerCrater: hole(56, 47, 7, 0.4),
    specialCrater: hole(65, 50, 11, 0.35),
    volley: one(240),
    powerVolley: one(280),
    specialVolley: one(330),
    selfShare: 0.3,
    // The table has another type for these two numbers than for the steps of the bee, and the bolt
    // shrinks evenly as it flies: that its damage does so too is read from that.
    flightFade: { seconds: 1.5, share: 0.6 },
  },
  {
    id: 'budu',
    name: 'Hình nhân',
    windFactor: 1,
    elevations: [15, 75],
    walkTime: 4500,
    hurtShare: 1.05,
    crater: hole(45, 30, 6, 0.25),
    powerCrater: hole(46, 30, 7, 0.15),
    specialCrater: hole(70, 48, 12, 0.35),
    volley: one(130),
    powerVolley: one(170),
    specialVolley: one(250),
    inflicts: 'poison',
  },
  {
    // Not in the original: the user's wish, after Boomer in GunBound. So light that it flies a plain
    // arc without wind, but curls more the stronger it is, as the user drew it. All its numbers are estimates.
    id: 'boomerang',
    name: 'Boomerang',
    windFactor: 3,
    curl: { full: 3, rise: 0.6, radius: 90, exit: 45, push: 300, bonus: 1.3 },
    elevations: [25, 75],
    walkTime: 3500,
    hurtShare: 0.96,
    // The holes are as large as the hammer's; `draw-boomerang-blast.ts` draws them.
    crater: hole(70, 45, 9, 0.6),
    powerCrater: hole(75, 44, 9, 0.55),
    specialCrater: hole(80, 50, 10, 0.6),
    volley: one(180),
    powerVolley: one(210),
    specialVolley: stream(120, 0, [70, 70, 70, 70]),
  },
  {
    // Not in the original: the user's idea, a tetris gun that was a throwing knife at first. No wind moves it, but it gets only half as far as others. It
    // digs straight down: good to hide in, and wide enough to fire out of. All its numbers are estimates.
    id: 'gravitydagger',
    name: 'Súng Xếp Hình',
    windFactor: 0,
    hang: 250,
    elevations: [25, 65],
    walkTime: 4000,
    hurtShare: 0.94,
    crater: hexagon(52, -11),
    powerCrater: hexagon(70, -20),
    specialCrater: hexagon(48, 4),
    volley: one(170),
    powerVolley: one(200),
    // They fly as one and drop one by one, each into the hole of the one before.
    specialVolley: [0, 150, 300, 450].map((hold) => ({ ...launch(70), hold })),
  },
  {
    // Not in the original either, and the user's idea: a weapon for digging. All its numbers are
    // estimates, with holes about as large as the cannon's, and for the special shot as the nuke's. What
    // makes others hurt more makes its holes larger, POWER too: the user's rule.
    id: 'marbles',
    name: 'Túi bi',
    windFactor: 0.7,
    bounce: { most: 3, fuse: 2500, up: 0.55, along: 0.8 },
    isDigger: true,
    elevations: [20, 60],
    walkTime: 3500,
    hurtShare: 0.94,
    crater: bubbles(84, 62, 7),
    powerCrater: bubbles(106, 82, 9),
    specialCrater: bubbles(116, 94, 10),
    volley: one(150),
    powerVolley: one(150),
    specialVolley: stream(300, 0, [120, 120]),
  },
  {
    id: 'dragon',
    name: 'Rồng',
    windFactor: 1,
    elevations: [25, 65],
    walkTime: 5000,
    hurtShare: 0.8,
    crater: hole(73, 55, 10, 0.25),
    powerCrater: hole(73, 55, 10, 0.25),
    specialCrater: hole(73, 55, 10, 0.25),
    volley: [launch(220), ...pair(0.03, 50, 100)],
    powerVolley: [launch(220, 0, -100), ...pair(0.04, 0), ...pair(0.02, 100)],
    specialVolley: [
      launch(220, 0, -100),
      ...pair(0.045, 0),
      ...pair(0.015, 100),
      ...pair(0.03, 200),
    ],
  },
];

const find = (weaponId: string) => WEAPONS.find(({ id }) => id === weaponId);
/** Pixels someone with this weapon can walk in a turn. */
export const getStamina = (weaponId: string): number =>
  Math.round(((find(weaponId)?.walkTime ?? 0) * WALK_SPEED) / 1000);
/** What share of a hit reaches someone with this weapon. */
export const getHurtShare = (weaponId: string): number => find(weaponId)?.hurtShare ?? 1;

/** What a weapon fires with the POWER item, as events and craters name it. */
export const getPowerId = (weaponId: string): string => `${weaponId}-power`;

/** What the nuke item fires, whatever the weapon, and what it does together with POWER. The holes are from `wa_nuclear_0.0m` and `_1`. */
export const NUKES = {
  nuclear: { crater: hole(110, 90, 10, 0.4), volley: one(400) },
  'nuclear-power': { crater: hole(125, 100, 12, 0.4), volley: one(450) },
};

export const RANDOM_WEAPON = 'random';
export const FIRST_WEAPON = 'cannon';
/** What a player can choose. The dragon only ever comes out of the random one, 1 time in 16. */
export const WEAPON_CHOICES: readonly string[] = [
  ...WEAPONS.map(({ id }) => id).filter((id) => id !== 'dragon'),
  RANDOM_WEAPON,
];
export const getWeaponName = (weaponId: string): string =>
  weaponId === RANDOM_WEAPON
    ? 'Ngẫu nhiên'
    : (WEAPONS.find(({ id }) => id === weaponId)?.name ?? weaponId);
