import { getPowerId, KILL_SCENE, WEAPONS } from '@taan/game';

import type { TPoint } from '@/game/camera';

/** Milliseconds, and pixels on a screen as large as the original's. */
type TImpact = { hold: number; shake: number; size: number };

const WINDUP_ZOOM = 1.5;
/** Milliseconds without looking around until the camera goes back to the shot. A guess. */
const LOOK_PAUSE = 600;
/** Milliseconds from side to side, and how high it hops for its size. Measured in the original. */
const SHAKE_PACE = 33;
const SHAKE_HOP = 0.4;

const POWER_IDS = new Set(WEAPONS.map(({ id }) => getPowerId(id)));

/** How long the camera stays on an explosion, and how it shakes. From the original's tables. */
const getImpact = (weaponId: string, isSpecial: boolean): TImpact => {
  if (weaponId.startsWith('nuclear')) return { hold: 1000, shake: 1500, size: 50 };
  if (weaponId.startsWith('dragon')) return { hold: 1000, shake: 1200, size: 50 };
  const hold = weaponId.startsWith('thunder') ? 800 : 500;
  if (isSpecial) return { hold, shake: 1000, size: 40 };
  if (POWER_IDS.has(weaponId)) return { hold, shake: 850, size: 30 };
  return { hold, shake: 700, size: 20 };
};

/** Decides what the camera shows while a shot is played back, and how fast time goes by. */
export const createDirector = () => {
  const flying = new Map<number, TPoint>();
  let followed: number | undefined;
  let focus: TPoint | undefined;
  let lastHit: TPoint | undefined;
  let holdLeft = 0;
  let isWindingUp = false;
  let kill: { getPoint: () => TPoint; time: number } | undefined;
  let shake: { impact: TImpact; time: number } | undefined;
  let isLookingAround = false;
  let lookPause = 0;
  let isFree = false;

  const getFocus = () => kill?.getPoint() ?? focus;

  return {
    fly: (missile: number, point: TPoint) => {
      flying.set(missile, point);
    },
    /** It has landed, or left the map. */
    drop: (missile: number) => {
      flying.delete(missile);
    },
    hit: (missile: number, point: TPoint, weaponId: string, isSpecial: boolean) => {
      flying.delete(missile);
      const impact = getImpact(weaponId, isSpecial);
      shake = { impact, time: 0 };
      lastHit = point;
      // The camera is not torn away from another one that still flies, or has just landed.
      if (missile !== followed) return;
      focus = point;
      holdLeft = impact.hold;
    },
    /** Before the first turn, which ends it. */
    show: (point: TPoint) => {
      focus = point;
    },
    windUp: (nextIsWindingUp: boolean) => {
      isWindingUp = nextIsWindingUp;
    },
    kill: (getPoint: () => TPoint) => {
      kill = { getPoint, time: 0 };
    },
    /** The player looks elsewhere: for a moment during a shot, else until something happens. */
    lookAway: () => {
      isLookingAround = true;
      lookPause = LOOK_PAUSE;
    },
    lookBack: () => {
      isLookingAround = false;
    },
    /** A free camera follows nothing: only the player moves it. */
    setFree: (nextIsFree: boolean) => {
      isFree = nextIsFree;
      isLookingAround = false;
    },
    isAway: () => isFree || isLookingAround,
    /** The next turn begins. */
    reset: () => {
      flying.clear();
      followed = undefined;
      focus = undefined;
      lastHit = undefined;
      holdLeft = 0;
      isWindingUp = false;
      kill = undefined;
    },
    /** Returns how much of this time goes by in the match. */
    slowDown: (elapsed: number): number => {
      if (shake) {
        shake.time += elapsed;
        if (shake.time >= shake.impact.shake) shake = undefined;
      }
      if (!kill) return elapsed;
      const from = kill.time - KILL_SCENE.delay;
      kill.time += elapsed;
      const to = kill.time - KILL_SCENE.delay;
      const slow = Math.max(0, Math.min(to, KILL_SCENE.duration) - Math.max(from, 0));
      if (to >= KILL_SCENE.duration) kill = undefined;
      return elapsed - slow * (1 - KILL_SCENE.speed);
    },
    /** Follows the first missile until it has landed, then the next. By time in the match. */
    follow: (elapsed: number) => {
      lookPause -= elapsed;
      if (lookPause <= 0 && getFocus()) isLookingAround = false;
      holdLeft = Math.max(0, holdLeft - elapsed);
      if (holdLeft > 0) return;
      const next = Math.min(...flying.keys());
      const point = flying.get(next);
      if (point) followed = next;
      focus = point ?? lastHit ?? focus;
    },
    /** What to look at, if anything but the active player. */
    getFocus,
    getZoom: () => {
      if (isFree) return 1;
      if (kill) return KILL_SCENE.zoom;
      return isWindingUp ? WINDUP_ZOOM : 1;
    },
    getShake: (): TPoint => {
      if (!shake) return { x: 0, y: 0 };
      const { impact, time } = shake;
      const size = impact.size * (1 - time / impact.shake) ** 2;
      return {
        x: size * Math.cos((Math.PI * time) / SHAKE_PACE),
        y: -size * SHAKE_HOP * Math.abs(Math.sin((Math.PI * time) / SHAKE_PACE)),
      };
    },
  };
};
