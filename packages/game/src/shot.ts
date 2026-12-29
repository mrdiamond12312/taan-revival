import { adjustDamage, getAbility } from './ability-rules';
import { curlAway } from './curl';
import { ABILITY } from './equipment';
import {
  catchBox,
  CATCH_RADIUS,
  chargeForShot,
  dropBox,
  rewardHit,
  SPECIAL_DELAY,
  type TShot,
  WINDUP,
} from './items';
import type { TCharacter, TCrater, TMatchEvent, TMatchState, TTerrain } from './match';
import { MONSTERS } from './missions';
import { dropCharacter, endFalls, getHeightAt, type TFalls } from './movement';
import { drawRandom } from './random';
import { getBonusShare, getExposedShare, getPoisonStacks, inflict, stackPoison } from './statuses';
import { applyCrater, getNormal, isGround, isInCrater, isSolid } from './terrain';
import {
  FULL_SPEED,
  getHurtShare,
  getMuzzle,
  getPowerId,
  getWindPush,
  GRAVITY,
  type TBounce,
  type TLaunch,
  type TWeapon,
} from './weapons';

/**
 * What a missile touches of a character, from the feet: it leans with the ground, like `MUZZLE`.
 * Fitted to direct hits of the original from the front, above and behind, to within some 3 pixels.
 */
const PLAYER_BODY = { ahead: 0, above: 25, radius: 22, halfWidth: 0 };
/** A direct hit explodes this share of the way from where it touches to the feet. Measured in the original. */
const BLAST_TO_FEET = 0.75;
export const getBlast = (touch: TPoint, feet: TPoint): TPoint => ({
  x: touch.x + (feet.x - touch.x) * BLAST_TO_FEET,
  y: touch.y + (feet.y - touch.y) * BLAST_TO_FEET,
});
/** A nuke flies by its own numbers, whatever the weapon. Checked in the original. */
const NUKE_FLIGHT = { windFactor: 1 };
/** Milliseconds from its landing to the flash that hurts, from the original's table of weapons. */
const NUKE_FUSE = 300;
/** Milliseconds after the launch from which it looks for someone. This and the next two: measured in the original. */
const HOMING_DELAY = 500;
/** Pixels to the middle of a body at which it turns there. */
export const HOMING_RANGE = 200;
/** Milliseconds from there to that middle, however far it is. */
const HOMING_FLIGHT = 250;
/** Pixels per millisecond that no missile reaches before it stops looking. */
const TOP_SPEED = 12;
/** Milliseconds after which it no longer looks. */
const HOMING_TIME = 10_000;

/** Pixels, and radians per second, of missiles that circle. The unit of the turning is a guess. */
const CIRCLE = { radius: 23, speed: 6 };

/** From this share of a full curl on, one sees that it has turned. */
const TOLD_STRENGTH = 0.5;

/**
 * Pixels past the sides and the top of the map at which a missile is given up. It may come back from
 * nearer: against the wind a boomerang gets 2600 pixels away before it turns, and none rises higher.
 */
const LOST_DISTANCE = 3000;

/** Milliseconds between two points of a path sent to the client: more of them show where it bounces. */
const SAMPLE_INTERVAL = 40;
const BOUNCE_SAMPLE_INTERVAL = 20;

type TPoint = { x: number; y: number };
type TMissile = {
  index: number;
  delay: number;
  damage: number;
  crater?: TLaunch['crater'];
  /** Hits this many milliseconds after it left, or later, do `share` of the damage. */
  bonus?: { from: number; share: number; isTold: boolean } | undefined;
  positionAt: (time: number) => TPoint;
  /** As in a `missile` event. */
  signal?: { lostAt: number; fallsAt: number; isFirst: boolean } | undefined;
  /** With the way it leaves on, and how the wind pushes it. */
  bounce?: (TBounce & { leave: TMissile['positionAt']; push: number }) | undefined;
  /** Those of the last time it was followed: when, and its whole way from then on. */
  bounces?: { at: number; positionAt: TMissile['positionAt'] }[];
};
type TFlight = TMissile & {
  duration: number;
  isHit: boolean;
  /** Where it explodes: not where it touched, after a direct hit. */
  blast: TPoint;
  caught: { boxId: number; at: number }[];
};

const landingOf = ({ delay, duration }: TFlight): number => delay + duration;

const isAlive = ({ health }: TCharacter): boolean => health > 0;

/**
 * What can be hit, from the feet: a circle, stretched sideways by `halfWidth` and up by `halfHeight`.
 * Monsters are upright boxes, which never lean.
 */
const shapeOf = ({ monsterId, slope, facing }: TCharacter) => {
  const size = MONSTERS[monsterId ?? '']?.radius;
  if (size !== undefined) {
    return { x: 0, y: -size * 1.5, radius: 0, halfWidth: size, halfHeight: size * 1.5 };
  }
  const { ahead, above, radius, halfWidth } = PLAYER_BODY;
  const [sin, cos] = [Math.sin((slope * Math.PI) / 180), Math.cos((slope * Math.PI) / 180)];
  return {
    x: ahead * facing * cos - above * sin,
    y: -ahead * facing * sin - above * cos,
    radius,
    halfWidth,
    halfHeight: 0,
  };
};

/** How far a point is from the nearest part of a body, across and down (negative above it). */
const offsetFromBody = (point: TPoint, body: TCharacter): TPoint => {
  const shape = shapeOf(body);
  const x = point.x - body.x - shape.x;
  const y = point.y - body.y - shape.y;
  const across = Math.max(0, Math.abs(x) - shape.halfWidth);
  const down = Math.max(0, Math.abs(y) - shape.halfHeight);
  const outside = Math.max(0, 1 - shape.radius / Math.max(1, Math.hypot(across, down)));
  return { x: across * outside, y: Math.sign(y) * down * outside };
};

export const distanceToBody = (point: TPoint, body: TCharacter): number => {
  const { x, y } = offsetFromBody(point, body);
  return Math.hypot(x, y);
};

/** Pixels that a blast reaches past its hole. */
const BLAST_MARGIN = 4;
/**
 * The share of the damage that reaches a body: all of it in the middle of the blast, then less and
 * less towards the edge, by a curve fitted to the green of the original's `_explosion_attr` pictures.
 * What counts is the point half way between the feet and the middle of the body, as measured there.
 */
export const getCloseness = (
  point: TPoint,
  body: TCharacter,
  { radiusX, radiusY, lift, fade }: Omit<TCrater, 'x' | 'y'>,
): number => {
  const shape = shapeOf(body);
  const x = point.x - body.x - shape.x / 2;
  const y = point.y - body.y - shape.y / 2;
  const across = x / (radiusX + BLAST_MARGIN);
  const down = y / (radiusY + (y > 0 ? lift : -lift) + BLAST_MARGIN);
  const distance = Math.hypot(across, down);
  return Math.max(0, 1 - fade * distance - (1 - fade) * distance ** 3);
};

/**
 * What a hit does to someone who already lost `before` to the same volley: past this much in all, only
 * a twentieth. Fitted to four single volleys in the original (443, 443, 428 and 459 health). Each volley
 * of +1, +2, x2 and x3 counts anew: there x3 with +2 takes more than 1000. It is a guess that a single
 * hit is never cut, and that items for more damage do not raise the limit.
 */
const VOLLEY_LIMIT = 430;
const PAST_LIMIT = 0.05;
export const limitHit = (before: number, damage: number): number => {
  const whole = before > 0 ? Math.max(0, VOLLEY_LIMIT - before) : damage;
  return damage <= whole ? damage : whole + (damage - whole) * PAST_LIMIT;
};

/** Flies a missile straight to the nearest enemy, once one is near and not behind it. */
export const homeIn = (
  positionAt: TMissile['positionAt'],
  getEnemies: (time: number) => TCharacter[],
): TMissile['positionAt'] => {
  const findNearest = (time: number) => {
    const point = positionAt(time);
    return getEnemies(time)
      .map((enemy) => {
        const shape = shapeOf(enemy);
        const middle = { x: enemy.x + shape.x, y: enemy.y + shape.y };
        return { middle, distance: Math.hypot(middle.x - point.x, middle.y - point.y) };
      })
      .sort((a, b) => a.distance - b.distance)[0];
  };
  /** Seen once in the original: it passed someone 100 pixels away, down and a little back. */
  const isBehind = (time: number, { x, y }: TPoint) => {
    const [before, point] = [positionAt(time - 1), positionAt(time)];
    return (point.x - before.x) * (x - point.x) + (point.y - before.y) * (y - point.y) <= 0;
  };
  for (let time = HOMING_DELAY; time < HOMING_TIME;) {
    const nearest = findNearest(time);
    if (!nearest) break;
    const { middle, distance } = nearest;
    if (distance <= HOMING_RANGE && !isBehind(time, middle)) {
      const noticedAt = time;
      const noticed = positionAt(noticedAt);
      return (now) => {
        if (now <= noticedAt) return positionAt(now);
        // It keeps going, even past the target, until something stops it.
        const way = (now - noticedAt) / HOMING_FLIGHT;
        return {
          x: noticed.x + (middle.x - noticed.x) * way,
          y: noticed.y + (middle.y - noticed.y) * way,
        };
      };
    }
    // Straight to when the nearest could be in range at the soonest: bots ask for hundreds of shots.
    time += Math.max(1, Math.floor((distance - HOMING_RANGE) / TOP_SPEED));
  }
  return positionAt;
};

/*
 * Math.sin and Math.cos may differ in the last digit between engines. That is fine: the server's
 * result is the only one that counts, and it sends the sampled paths.
 */
const launch = (
  shooter: TCharacter,
  weapon: TWeapon,
  { missiles, isHoming, isNuke }: TShot,
  angle: number,
  power: number,
  wind: number,
  /** Those a homing missile may choose from, at a time of the shot. */
  getEnemies: (at: number) => TCharacter[],
): TMissile[] => {
  const { x, y } = getMuzzle(shooter);
  return missiles.map(
    ({ offset, delay, extraPower, damage, phase, wave, hold = 0, crater }, index) => {
      // The same upwards on both sides.
      const radians = ((angle + offset * shooter.facing) * Math.PI) / 180;
      const speed = FULL_SPEED * Math.max(0, power + extraPower);
      const speedX = Math.cos(radians) * speed;
      const speedY = -Math.sin(radians) * speed;
      const push = getWindPush(isNuke ? NUKE_FLIGHT : weapon, wind);
      const curl = isNuke ? undefined : weapon.curl;
      const strength = curl ? Math.min(1, Math.abs(wind) / curl.full) : 0;
      const curled =
        curl && strength > 0
          ? curlAway({ x, y }, { x: speedX, y: speedY }, wind, GRAVITY, curl)
          : undefined;
      const isPlain = phase === undefined && !wave;
      const pace = isNuke ? 1 : (weapon.pace ?? 1);
      const topAt = Math.max(0, Math.round((-speedY / GRAVITY) * 1000));
      const hang = isNuke ? undefined : weapon.hang;
      const positionAt = (realTime: number): TPoint => {
        const time = realTime * pace;
        const seconds = time / 1000;
        const point = {
          x: x + speedX * seconds + (push * seconds ** 2) / 2,
          y: y + speedY * seconds + (GRAVITY * seconds ** 2) / 2,
        };
        if (hang !== undefined && time > topAt) {
          const top = topAt / 1000;
          const falling = Math.max(0, time - topAt - hang - hold) / 1000;
          point.x = x + speedX * top;
          point.y = y + speedY * top + (GRAVITY * (top ** 2 + falling ** 2)) / 2;
        }
        if (curled) {
          const turned = curled.positionAt(seconds);
          point.x += (turned.x - point.x) * strength;
          point.y += (turned.y - point.y) * strength;
        }
        if (isPlain) return point;
        if (phase !== undefined) {
          const turned = phase + CIRCLE.speed * seconds;
          point.x += CIRCLE.radius * Math.cos(turned);
          point.y += CIRCLE.radius * Math.sin(turned);
        }
        if (wave) {
          const ahead = Math.atan2(speedY + GRAVITY * seconds, speedX + push * seconds);
          const swing = wave.size * Math.sin(2 * Math.PI * wave.speed * seconds + wave.phase);
          point.x -= swing * Math.sin(ahead);
          point.y += swing * Math.cos(ahead);
        }
        return point;
      };
      const leave = isHoming ? homeIn(positionAt, (time) => getEnemies(delay + time)) : positionAt;
      return {
        index,
        delay,
        damage,
        crater,
        bonus: curl &&
          curled && {
            from: curled.turnedAt * 1000,
            share: 1 + (curl.bonus - 1) * strength,
            // In less wind it hardly turns, and a few points more are nothing to celebrate.
            isTold: strength >= TOLD_STRENGTH,
          },
        positionAt: leave,
        signal:
          hang === undefined
            ? undefined
            : { lostAt: topAt, fallsAt: topAt + hang + hold, isFirst: hold === 0 },
        bounce: weapon.bounce && !isNuke ? { ...weapon.bounce, leave, push } : undefined,
      };
    },
  );
};

/** The way of a missile that touches the ground at a time: the same until then, and off it after. */
const bounceOff = (
  terrain: TTerrain,
  before: TMissile['positionAt'],
  at: number,
  { up, along, push }: NonNullable<TMissile['bounce']>,
): TMissile['positionAt'] => {
  const from = before(at - 1);
  const touch = before(at);
  const speed = { x: (touch.x - from.x) * 1000, y: (touch.y - from.y) * 1000 };
  const normal = getNormal(terrain, touch.x, touch.y);
  const into = Math.min(0, speed.x * normal.x + speed.y * normal.y);
  const speedX = (speed.x - into * normal.x) * along - into * up * normal.x;
  const speedY = (speed.y - into * normal.y) * along - into * up * normal.y;
  return (time) => {
    if (time < at) return before(time);
    const seconds = (time - at) / 1000;
    return {
      x: from.x + speedX * seconds + (push * seconds ** 2) / 2,
      y: from.y + speedY * seconds + (GRAVITY * seconds ** 2) / 2,
    };
  };
};

/**
 * Follows a missile, a millisecond (one or two pixels) at a time, until it hits or is lost. One that
 * was followed before keeps its bounces from before `dugAt`, when the ground was last changed.
 */
const fly = (
  state: TMatchState,
  terrain: TTerrain,
  missile: TMissile,
  falls: TFalls,
  {
    step = 1,
    dugAt = 0,
    from = 0,
    holes = [],
  }: {
    step?: number;
    dugAt?: number;
    /** Goes on from this time on its way, as if these holes were there. */
    from?: number;
    holes?: readonly TCrater[];
  } = {},
): TFlight => {
  const bodies = state.characters.filter(isAlive).map((c) => {
    const { x, y, radius, halfWidth, halfHeight } = shapeOf(c);
    const reach = radius + halfWidth;
    return { character: c, middle: c.x + x, reach, y, radius, halfWidth, halfHeight };
  });
  const isTouched = ({ x, y }: TPoint, body: (typeof bodies)[number], duration: number) => {
    const across = Math.abs(x - body.middle);
    if (across > body.reach) return false;
    const feet = getHeightAt(falls, body.character, missile.delay + duration);
    const toSide = Math.max(0, across - body.halfWidth);
    const down = Math.max(0, Math.abs(y - feet - body.y) - body.halfHeight);
    return toSide * toSide + down * down <= body.radius * body.radius;
  };
  // It starts inside the shooter, and whoever shares that place: they are safe until it has left.
  const start = missile.positionAt(from);
  const leaving = new Set(bodies.filter((body) => isTouched(start, body, from)));
  const isDug = ({ x, y }: TPoint) =>
    holes.some((hole) => isInCrater(hole, Math.floor(x), Math.floor(y))) && !isSolid(terrain, x, y);
  const caught: TFlight['caught'] = [];
  const boxes = new Set(state.boxes);
  const shooter = state.characters.find(({ id }) => id === state.activeId);
  const reach = shooter ? getAbility(shooter, ABILITY.catchRadius) : 0;
  const catchRadius = CATCH_RADIUS * (1 + reach / 100);
  const { bounce } = missile;
  const bounces = missile.bounces?.filter(({ at }) => missile.delay + at < dugAt) ?? [];
  let positionAt = bounces.at(-1)?.positionAt ?? bounce?.leave ?? missile.positionAt;
  // Nothing is made anew in here: bots follow hundreds of shots before each of theirs.
  for (let duration = from + step; ; duration += step) {
    const point = positionAt(duration);
    for (const box of boxes) {
      const x = box.x - point.x;
      const y = box.y - point.y;
      if (x * x + y * y > catchRadius ** 2) continue;
      caught.push({ boxId: box.id, at: missile.delay + duration });
      boxes.delete(box);
    }
    // Below the map nothing comes back; past its sides and top it may.
    const isLost =
      point.y >= terrain.height ||
      point.y < -LOST_DISTANCE ||
      point.x < -LOST_DISTANCE ||
      point.x >= terrain.width + LOST_DISTANCE;
    if (isLost) {
      return { ...missile, positionAt, bounces, duration, isHit: false, blast: point, caught };
    }
    const [first] = bounces;
    let isHit = bounce !== undefined && first !== undefined && duration >= first.at + bounce.fuse;
    let blast = point;
    for (const body of bodies) {
      if (!isTouched(point, body, duration)) leaving.delete(body);
      else if (!leaving.has(body)) {
        isHit = true;
        const y = getHeightAt(falls, body.character, missile.delay + duration);
        blast = getBlast(point, { x: body.character.x, y });
      }
    }
    if (!isHit && isGround(terrain, point.x, point.y) && !isDug(point)) {
      if (bounce && bounces.length < bounce.most) {
        // With larger steps it goes back to the first touch: a few pixels off are many where it lands.
        for (let back = 1; back < step; back++) {
          const { x, y } = positionAt(duration - 1);
          if (!isGround(terrain, x, y)) break;
          duration--;
        }
        positionAt = bounceOff(terrain, positionAt, duration, bounce);
        bounces.push({ at: duration, positionAt });
      } else isHit = true;
    }
    if (isHit) return { ...missile, positionAt, bounces, duration, isHit, blast, caught };
  }
};

/** What being in the air this long does to the damage. */
const getFlightShare = ({ flightShares, flightFade }: TWeapon, duration: number): number => {
  const seconds = duration / 1000;
  if (flightFade) {
    return 1 - (1 - flightFade.share) * Math.min(1, seconds / flightFade.seconds);
  }
  return flightShares?.filter(({ from }) => seconds >= from).at(-1)?.share ?? 1;
};

const hasBonus = ({ bonus, duration }: TFlight): boolean =>
  bonus !== undefined && duration >= bonus.from;

/** What its flight does to the damage of a missile. A nuke is not the weapon's own. */
const getMissileShare = (weapon: TWeapon, { isNuke }: TShot, flight: TFlight): number =>
  (isNuke ? 1 : getFlightShare(weapon, flight.duration)) *
  (hasBonus(flight) ? (flight.bonus?.share ?? 1) : 1);

/** Quicker for a bot that tries many shots, and right to within a few pixels. */
const GUESS_STEP = 4;

const PASSING_STEP = 40;
/** How near a missile comes to any of these on its way. */
const findClearance = ({ positionAt, duration }: TFlight, bodies: TCharacter[]): number => {
  let nearest = Infinity;
  if (bodies.length === 0) return nearest;
  for (let time = 0; time < duration; time += PASSING_STEP) {
    const point = positionAt(time);
    for (const body of bodies) nearest = Math.min(nearest, distanceToBody(point, body));
  }
  return nearest;
};

/** Whether two missiles of a shot fly along the same line, one behind the other. */
const isSameWay = (one: TLaunch, other: TLaunch | undefined): boolean =>
  one.offset === other?.offset &&
  one.extraPower === other.extraPower &&
  one.phase === other.phase &&
  one.wave?.phase === other.wave?.phase;

/**
 * The power with which a shot at this angle goes right through a body, if the ground lets it.
 * Undefined when it cannot, or for missiles that fly no plain arc.
 */
export const findPower = (
  shooter: TCharacter,
  weapon: TWeapon,
  { missiles, isNuke }: TShot,
  wind: number,
  angle: number,
  target: TCharacter,
): number | undefined => {
  const isPlainArc = isNuke || !(weapon.curl ?? weapon.bounce ?? weapon.hang);
  if (!isPlainArc) return undefined;
  const from = getMuzzle(shooter);
  const shape = shapeOf(target);
  const across = target.x + shape.x - from.x;
  const up = from.y - target.y - shape.y;
  const [cos, sin] = [Math.cos((angle * Math.PI) / 180), Math.sin((angle * Math.PI) / 180)];
  const push = getWindPush(isNuke ? NUKE_FLIGHT : weapon, wind);
  // Seen from the line of the shot, only the gravity and the wind bring it to the target.
  const squared = (2 * (across * sin - up * cos)) / (push * sin + GRAVITY * cos);
  if (!(squared > 0)) return undefined;
  const speed =
    ((across - (push * squared) / 2) * cos + (up + (GRAVITY * squared) / 2) * sin) /
    Math.sqrt(squared);
  const power = speed / FULL_SPEED - (missiles.find(({ offset }) => offset === 0)?.extraPower ?? 0);
  return power > 0 && power <= 1 ? power : undefined;
};

/** Pixels from an enemy at which it need not dig on to get nearer. */
const DUG_NEAR = 20;

type TGuess = TPoint & {
  isHit: boolean;
  boxes: number;
  share: number;
  clearance: number;
  /** Where those before it explode, which open its way. */
  holes: TPoint[];
  /** How many shots just like it come before, to open the way for this one. */
  digs: number;
};

/**
 * Where the middle missile of a shot would hit, what its flight does to the damage, how many boxes it
 * catches, and how near it comes to a teammate. Those that fly the same way go on through the holes of
 * the ones before: it is the one that gets nearest to an enemy.
 */
export const guessLanding = (
  state: TMatchState,
  terrain: TTerrain,
  shooter: TCharacter,
  weapon: TWeapon,
  shot: TShot,
  { angle, power }: { angle: number; power: number },
  {
    isGuess = false,
    digs: mostDigs = 0,
    line,
  }: {
    /** Good enough to compare places, not to fire: a boomerang may cut a corner. */
    isGuess?: boolean;
    /** With at most so many shots before it on the same way. */
    digs?: number;
    /** One of a spread to follow in place of the middle one. */
    line?: TLaunch | undefined;
  } = {},
): TGuess | undefined => {
  const enemies = state.characters.filter((c) => isAlive(c) && c.team !== shooter.team);
  // Only this one: a volley may have twenty more.
  const middle = line ?? shot.missiles.find(({ offset }) => offset === 0) ?? shot.missiles[0];
  const aimed = { ...shot, missiles: middle ? [middle] : [] };
  const [missile] = launch(shooter, weapon, aimed, angle, power, state.wind, () => enemies);
  if (!missile) return undefined;
  // One that turns back has to pass close by corners.
  const step = weapon.curl && !isGuess ? 1 : GUESS_STEP;
  let flight = fly(state, terrain, missile, new Map(), { step });
  // Off the ground each goes its own way.
  const inLine =
    weapon.bounce && !shot.isNuke ? [] : shot.missiles.filter((one) => isSameWay(one, middle));
  const measure = ({ blast }: TFlight) =>
    Math.min(...enemies.map((enemy) => distanceToBody(blast, enemy)));
  const holes: TCrater[] = [];
  const caughtIds = new Set(flight.caught.map(({ boxId }) => boxId));
  let used = 0;
  let nearest = flight.isHit ? measure(flight) : 0;
  let last = flight;
  while (nearest > DUG_NEAR && holes.length + 1 < inLine.length * (mostDigs + 1)) {
    const { x, y } = last.blast;
    const crater = inLine[holes.length % inLine.length]?.crater ?? shot.crater;
    holes.push({ ...crater, x: Math.round(x), y: Math.round(y) });
    const next = fly(state, terrain, missile, new Map(), { step, from: last.duration, holes });
    // Lost, or at ground that never breaks.
    if (!next.isHit || next.duration <= last.duration + step) break;
    for (const { boxId } of next.caught) caughtIds.add(boxId);
    const distance = measure(next);
    if (distance < nearest) {
      nearest = distance;
      flight = next;
      used = holes.length;
    }
    last = next;
  }
  const { isHit, blast } = flight;
  const team = state.characters.filter(
    (c) => isAlive(c) && c.team === shooter.team && c.id !== shooter.id,
  );
  const clearance = findClearance(flight, team);
  const size = Math.max(1, inLine.length);
  // Those that open the way hurt nobody.
  const share = getMissileShare(weapon, shot, flight) * (1 - (used % size) / size);
  return {
    ...blast,
    isHit,
    boxes: caughtIds.size,
    share,
    clearance,
    holes: holes.slice(0, used),
    digs: Math.floor(used / size),
  };
};

const samplePath = ({ positionAt, duration, bounce }: TFlight): TPoint[] => {
  const segments = Math.ceil(duration / (bounce ? BOUNCE_SAMPLE_INTERVAL : SAMPLE_INTERVAL));
  return Array.from({ length: segments + 1 }, (_, index) =>
    positionAt((index * duration) / segments),
  );
};

const resists = (state: TMatchState, character: TCharacter): boolean => {
  const percent = getAbility(character, ABILITY.resistance);
  return percent > 0 && drawRandom(state) * 100 < percent;
};

const explode = (
  state: TMatchState,
  terrain: TTerrain,
  shooter: TCharacter,
  weapon: TWeapon,
  shot: TShot,
  flight: TFlight,
  falls: TFalls,
  /** What each has lost to the volley of this missile. */
  lost: Map<string, number>,
  events: TMatchEvent[],
): void => {
  const point = flight.blast;
  const at = landingOf(flight);
  const hurtAt = at + (shot.isNuke ? NUKE_FUSE : 0);
  const crater = {
    x: Math.round(point.x),
    y: Math.round(point.y),
    ...(flight.crater ?? shot.crater),
  };
  applyCrater(terrain, crater);
  state.craters.push(crater);
  events.push({ type: 'explode', at, missile: flight.index, crater });
  const enemyIds = new Set(
    state.characters.filter(({ team }) => team !== shooter.team).map(({ id }) => id),
  );

  const isBonus = hasBonus(flight) && flight.bonus?.isTold;
  const damage = flight.damage * shot.damageShare * getMissileShare(weapon, shot, flight);
  const touched = state.characters.filter(isAlive).map((character) => {
    const body = { ...character, y: getHeightAt(falls, character, at) };
    return { character, closeness: getCloseness(point, body, crater) };
  });
  const struck = touched.filter(
    ({ character, closeness }) => closeness > 0 && character.team !== shooter.team,
  ).length;
  for (const { character, closeness } of touched) {
    const before = lost.get(character.id) ?? 0;
    const plain =
      damage *
      closeness *
      getHurtShare(character.weaponId) *
      getExposedShare(character) *
      getBonusShare(shooter, character) *
      (character.id === shooter.id ? (weapon.selfShare ?? 1) : 1);
    const adjusted = adjustDamage(plain, {
      state,
      shooter,
      target: character,
      shot,
      share: flight.damage / shot.volleyDamage,
      closeness,
      struck,
      isAgain: events.some((event) => event.type === 'damage' && event.id === character.id),
    });
    const amount = Math.min(character.health, Math.round(limitHit(before, adjusted)));
    if (amount <= 0) continue;
    character.health -= amount;
    lost.set(character.id, before + amount);
    if (character.team !== shooter.team) {
      const isFirst = !events.some((event) => event.type === 'damage' && enemyIds.has(event.id));
      if (isFirst) rewardHit(state, shooter, closeness);
      keepScore(state, shooter, character, amount);
    }
    const { id, health } = character;
    events.push({ type: 'damage', at: hurtAt, id, amount, health, ...(isBonus && { isBonus }) });
    if (health === 0) events.push({ type: 'death', at: hurtAt, id });
    else if (
      weapon.inflicts &&
      !shot.isNuke &&
      character.team !== shooter.team &&
      !resists(state, character)
    ) {
      inflict(character, shooter, weapon.inflicts, shot.isSpecial);
    }
  }
};

const keepScore = (
  state: TMatchState,
  shooter: TCharacter,
  target: TCharacter,
  amount: number,
): void => {
  shooter.score.damage += amount;
  if (!target.hurtBy.includes(shooter.id)) target.hurtBy.push(shooter.id);
  if (target.health > 0) return;
  shooter.score.kills++;
  for (const { id, score } of state.characters) {
    if (id !== shooter.id && target.hurtBy.includes(id)) score.assists++;
  }
};

/** Fires every missile. Whoever loses the ground falls at once, on the way of those that follow. */
export const shoot = (
  state: TMatchState,
  terrain: TTerrain,
  shooter: TCharacter,
  weapon: TWeapon,
  shot: TShot,
  aim: { angle: number; power: number },
  events: TMatchEvent[],
): void => {
  const { id, facing } = shooter;
  const damageBefore = shooter.score.damage;
  const stacksBefore = new Map(state.characters.map((c) => [c.id, getPoisonStacks(c)]));
  const fired = {
    weaponId: shot.ammoId,
    isSpecial: shot.isSpecial,
  };
  if (shot.isSpecial) {
    const duration = SPECIAL_DELAY;
    events.push({ type: 'special', at: 0, id, weaponId: weapon.id, facing, duration });
  }
  for (const { at, isExtra } of shot.starts) {
    // The original raises the weapon the same way for a POWER shot.
    const kind =
      isExtra || shot.ammoId === getPowerId(weapon.id)
        ? 'again'
        : shot.isSpecial
          ? 'special'
          : 'first';
    events.push({ type: 'shoot', at, id, facing, kind, ...fired, duration: WINDUP });
  }
  const { angle, power } = aim;
  const enemies = state.characters.filter((c) => isAlive(c) && c.team !== shooter.team);
  const falls: TFalls = new Map();
  const deaths = new Map<string, number>();
  const getEnemies = (at: number) =>
    falls.size + deaths.size === 0
      ? enemies
      : enemies
          .filter((enemy) => at < (deaths.get(enemy.id) ?? Infinity))
          .map((enemy) => ({ ...enemy, y: getHeightAt(falls, enemy, at) }));
  const launchAll = () => launch(shooter, weapon, shot, angle, power, state.wind, getEnemies);
  const volleySize = shot.missiles.length / shot.starts.length;
  const losses = shot.starts.map(() => new Map<string, number>());
  let dugAt = 0;
  let flying = launchAll().map((missile) => fly(state, terrain, missile, falls));
  // Earliest first, and flown again after the holes before it: it may go through one. A hole only
  // ever makes a flight longer, so the others cannot come earlier than they were.
  while (flying.length > 0) {
    const [earliest, ...others] = flying.sort((a, b) => landingOf(a) - landingOf(b));
    if (!earliest) break;
    const next = fly(state, terrain, earliest, falls, { dugAt });
    if (landingOf(next) > landingOf(earliest)) {
      flying = [next, ...others];
      continue;
    }
    flying = others;
    events.push({
      type: 'missile',
      at: next.delay,
      missile: next.index,
      ...(next.crater ? { weaponId: next.crater.art, isSpecial: false } : fired),
      ...(shot.boostId && { boostId: shot.boostId }),
      ...(next.bonus?.isTold && next.duration > next.bonus.from && { bonusAt: next.bonus.from }),
      ...(next.signal && { signal: next.signal }),
      ...(next.bounces?.length && { bouncesAt: next.bounces.map(({ at }) => at) }),
      path: samplePath(next),
      duration: next.duration,
    });
    for (const { boxId, at } of next.caught) catchBox(state, shooter, boxId, at, events);
    if (!next.isHit) continue;
    const lost = losses[Math.floor(next.index / volleySize)] ?? new Map<string, number>();
    explode(state, terrain, shooter, weapon, shot, next, falls, lost, events);
    dugAt = landingOf(next);
    const before = JSON.stringify([...falls]);
    for (const character of state.characters.filter(isAlive)) {
      dropCharacter(terrain, character, landingOf(next), events, falls);
    }
    const dead = enemies.filter((enemy) => !isAlive(enemy) && !deaths.has(enemy.id));
    for (const enemy of dead) deaths.set(enemy.id, landingOf(next));
    // Someone who falls may come in the way of the others, which then land earlier, and those that
    // home in look for someone else than the dead. Those that bounce take another way in the new hole.
    if (dead.length > 0 || weapon.bounce || JSON.stringify([...falls]) !== before) {
      const launched = launchAll();
      flying = flying.map((flight) =>
        fly(state, terrain, { ...flight, ...launched[flight.index] }, falls, { dugAt }),
      );
    }
  }
  if (weapon.inflicts === 'poison' && !shot.isNuke) {
    const hit = new Set(events.flatMap((event) => (event.type === 'damage' ? [event.id] : [])));
    for (const enemy of enemies) {
      if (hit.has(enemy.id)) stackPoison(enemy, stacksBefore.get(enemy.id) ?? 0);
    }
  }
  for (const character of state.characters) {
    const isHit = events.some((event) => event.type === 'damage' && event.id === character.id);
    if (character.abilities && isHit) character.timesHit = (character.timesHit ?? 0) + 1;
  }
  endFalls(state.characters, falls, events);
  dropBox(state, terrain, events);
  chargeForShot(shooter, shooter.score.damage - damageBefore);
  shooter.score.shots++;
  if (shooter.score.damage > damageBefore) shooter.score.hits++;
};
