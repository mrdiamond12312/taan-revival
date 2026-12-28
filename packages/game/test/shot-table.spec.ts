import { describe, expect, it } from 'vitest';

import { applyAction, planShot, SPECIAL_ITEM, WEAPONS } from '../src';
import { isGround, isInCrater } from '../src/terrain';
import { getWindPush, GRAVITY } from '../src/weapons';

import { createTerrain, expectOk, GROUND, leanFor, startMatch } from './helpers';

const SCREEN = 1024;

/** By angle: how many screens away, and the power that players of the original use for it. */
const TABLE: Record<number, [screens: number, power: number][]> = {
  30: [
    [0.25, 22],
    [0.5, 35],
  ],
  40: [
    [0.5, 31],
    [1, 43],
    [1.5, 51],
    [2, 62],
  ],
  50: [
    [0.5, 30],
    [1, 45],
    [1.5, 53],
    [2, 65],
  ],
  60: [
    [0.25, 22],
    [0.5, 35],
    [0.75, 44],
    [1, 49],
    [1.5, 60],
    [2, 70],
  ],
  70: [
    [0.5, 39],
    [1, 56],
    [1.5, 70],
    [2, 80],
  ],
  75: [[1.5, 80]],
};

/** How far a shot lands from the shooter. */
const land = (angle: number, power: number, wind = 0, weaponId = 'cannon') => {
  const terrain = createTerrain(4000);
  const state = { ...startMatch(terrain, 1, 2), wind };
  // The other one stands behind, out of the way.
  state.characters = state.characters.map((c) => ({ ...c, weaponId, x: c.id === 'p0' ? 800 : 20 }));
  const action = { type: 'shoot', facing: 1, angle, power: power / 100 } as const;
  return (
    (expectOk(applyAction(leanFor(state, angle), terrain, action)).state.craters[0]?.x ?? NaN) - 800
  );
};
/** The power that reaches as far. */
const findPower = (angle: number, distance: number, wind = 0, weaponId = 'cannon') => {
  let [low, high] = [0, 100];
  while (high - low > 0.05) {
    const middle = (low + high) / 2;
    if (land(angle, middle, wind, weaponId) < distance) low = middle;
    else high = middle;
  }
  return high;
};

describe("the players' tables", () => {
  const entries = Object.entries(TABLE).flatMap(([angle, rows]) =>
    rows.map(([screens, power]) => ({ angle: Number(angle), screens, power })),
  );

  it.each(entries)('$angle degrees, $screens screens: $power', ({ angle, screens, power }) => {
    // The tables contradict each other by a few points, so none can be met exactly.
    expect(Math.abs(findPower(angle, screens * SCREEN) - power)).toBeLessThan(4.5);
  });

  it.each([
    { weaponId: 'cannon', angle: 50, power: 1 },
    { weaponId: 'cannon', angle: 40, power: 0.5 },
    { weaponId: 'paper', angle: 40, power: 0.75 },
    { weaponId: 'paper', angle: 60, power: 2 },
    { weaponId: 'fan', angle: 40, power: 0.75 },
    { weaponId: 'fan', angle: 60, power: 2 },
    { weaponId: 'hammer', angle: 50, power: 0.25 },
  ])('$weaponId at $angle: $power more against a wind of 1', ({ weaponId, angle, power }) => {
    const more = findPower(angle, SCREEN, -1, weaponId) - findPower(angle, SCREEN, 0, weaponId);
    expect(Math.abs(more - power)).toBeLessThan(0.7);
  });

  // Not the dragon: of its fireballs an outer one lands first.
  it.each([
    ['paper', 0.3],
    ['crossbow', 0.36],
    ['fan', 0.4],
    ['cannon', 0.5],
    ['thunder', 0.5],
    ['flyingdagger', 0.6],
    ['hammer', 0.8],
  ])('moves a high shot of the %s by a degree for a wind of %d', (weaponId, wind) => {
    const degree = land(74, 80, 0, weaponId) - land(75, 80, 0, weaponId);
    const moved = land(75, 80, wind, weaponId) - land(75, 80, 0, weaponId);
    // Rules of thumb of players, rounded: the measured wind below counts for more.
    expect(Math.abs((wind * degree) / moved - wind)).toBeLessThan(0.1);
  });
});

it('pushes as much as the wind in a video of the original', () => {
  const gun = WEAPONS.find(({ id }) => id === 'gun');
  if (!gun) throw new Error('No gun');
  // In a wind of 3.3 its bullets gained this much speed sideways for each bit of speed downwards.
  expect(Math.abs(getWindPush(gun, 3.3) / GRAVITY - 0.123)).toBeLessThan(0.002);
});

it('flies the crossbow as measured in the original: the same arc, 1.2 times as fast', () => {
  const terrain = createTerrain(4000);
  const state = { ...startMatch(terrain, 1, 2), wind: -3.8 };
  const characters = state.characters.map((c) => ({ ...c, weaponId: 'crossbow', x: c.x + 1000 }));
  const shot = { type: 'shoot', facing: 1, angle: 48, power: 0.522 } as const;
  const { events } = expectOk(applyAction({ ...state, characters }, terrain, shot));
  const path = events.find((event) => event.type === 'missile')?.path ?? [];
  // Speed from the first points, 40 ms apart, and its change from there to one 800 ms later.
  const speedAt = (index: number, axis: 'x' | 'y') =>
    ((path[index + 1]?.[axis] ?? NaN) - (path[index]?.[axis] ?? NaN)) / 0.04;
  const changeOf = (axis: 'x' | 'y') => (speedAt(20, axis) - speedAt(0, axis)) / 0.8;
  expect(Math.abs(speedAt(0, 'x') - 830)).toBeLessThan(30);
  expect(Math.abs(changeOf('y') - 1123)).toBeLessThan(70);
  expect(Math.abs(changeOf('x') + 203)).toBeLessThan(70);
});

it('fans a volley of the crossbow out as measured in the original', () => {
  const terrain = createTerrain(4000);
  const state = { ...startMatch(terrain, 1, 2), wind: -2.4 };
  const characters = state.characters.map((c) => ({
    ...c,
    weaponId: 'crossbow',
    x: c.id === 'p0' ? 1000 : 3500,
    usedItems: c.id === 'p0' ? ['triple_spread'] : [],
  }));
  const shot = { type: 'shoot', facing: 1, angle: 54, power: 0.394 } as const;
  const { events } = expectOk(applyAction({ ...state, characters }, terrain, shot));
  const [near = NaN, middle = NaN, far = NaN] = events
    .flatMap((event) => (event.type === 'missile' ? [event.path.at(-1)?.x ?? NaN] : []))
    .sort((a, b) => a - b);
  // There it fell 140 pixels below the muzzle, and here 27: a little less far apart.
  expect(Math.abs(middle - near - 137)).toBeLessThan(15);
  expect(Math.abs(far - middle - 143)).toBeLessThan(15);
});

it('turns a homing shot near an enemy, then flies it straight', () => {
  const terrain = createTerrain(4000);
  const state = { ...startMatch(terrain, 1, 2), wind: 0 };
  const characters = state.characters.map((c) => ({
    ...c,
    weaponId: 'crossbow',
    x: c.id === 'p0' ? 1000 : 1450,
    charge: 100,
    usedItems: c.id === 'p0' ? [SPECIAL_ITEM] : [],
  }));
  const shot = { type: 'shoot', facing: 1, angle: 54, power: 0.35 } as const;
  const { events } = expectOk(applyAction({ ...state, characters }, terrain, shot));
  const path = events.find((event) => event.type === 'missile')?.path ?? [];
  // Without homing it lands more than 100 pixels past the enemy.
  expect(Math.abs((path.at(-1)?.x ?? NaN) - 1450)).toBeLessThan(25);
  const [a, b, c] = [path.at(-4), path.at(-3), path.at(-2)];
  if (!a || !b || !c) throw new Error('Too short a flight');
  // The points are only about 40 ms apart.
  expect(Math.abs(Math.hypot(c.x - b.x, c.y - b.y) / 0.04 - 760)).toBeLessThan(60);
  expect(Math.atan2(c.y - b.y, c.x - b.x)).toBeCloseTo(Math.atan2(b.y - a.y, b.x - a.x), 1);
});

describe('the boomerang', () => {
  const START = 2000;
  /** How far it lands and how far it gets, and how often it turns between forwards and backwards. */
  const fly = (angle: number, power: number, wind: number, start = START) => {
    const terrain = createTerrain(4000);
    const state = { ...startMatch(terrain, 1, 2), wind };
    state.characters = state.characters.map((c) => ({
      ...c,
      weaponId: 'boomerang',
      x: c.id === 'p0' ? start : 20,
    }));
    const action = { type: 'shoot', facing: 1, angle, power } as const;
    const { events } = expectOk(applyAction(leanFor(state, angle), terrain, action));
    const path = events.flatMap((event) => (event.type === 'missile' ? event.path : []));
    const from = path[0]?.x ?? NaN;
    const ways = path.slice(1).map(({ x }, index) => Math.sign(x - (path[index]?.x ?? 0)));
    return {
      turns: ways.filter((way, index) => index > 0 && way !== ways[index - 1]).length,
      farthest: Math.max(...path.map(({ x }) => x)) - from,
      landing: (path.at(-1)?.x ?? NaN) - from,
    };
  };

  it('flies a plain arc without wind, and turns more the more of it there is', () => {
    expect(fly(60, 0.5, 0).turns).toBe(0);
    const landings = Array.from({ length: 41 }, (_, step) => fly(45, 0.6, step / -10).landing);
    const steps = landings.slice(1).map((landing, index) => (landings[index] ?? NaN) - landing);
    // Never farther in more wind, and never suddenly.
    expect(Math.min(...steps)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...steps)).toBeLessThan(80);
    // Higher up it has the time to come back past whoever threw it.
    expect(fly(60, 0.6, -4).landing).toBeLessThan(-200);
  });

  it('turns back once against the wind, and loops with it', () => {
    const against = fly(50, 0.6, -3);
    expect(against.turns).toBe(1);
    expect(against.landing).toBeLessThan(against.farthest - 200);
    const along = fly(60, 0.5, 3);
    expect(along.turns).toBe(2);
    expect(along.landing).toBe(along.farthest);
  });

  it('comes back from outside the map', () => {
    const nearEdge = fly(50, 0.6, -3, 3600);
    expect(nearEdge.farthest).toBeGreaterThan(400);
    expect(nearEdge.landing).toBeCloseTo(fly(50, 0.6, -3, 1600).landing);
  });

  it('is given up below the map', () => {
    // It lands past the edge, where there is no ground.
    const { landing } = fly(45, 0.6, 0, 3800);
    expect(landing).toBeGreaterThan(200);
    expect(landing).toBeLessThan(3200);
  });

  it('hurts more once it has turned', () => {
    const hurt = (wind: number) => {
      const terrain = createTerrain(4000);
      const state = { ...startMatch(terrain, 1, 2), wind };
      const x = START + Math.round(fly(60, 0.5, wind).landing);
      state.characters = state.characters.map((c) =>
        c.id === 'p0' ? { ...c, weaponId: 'boomerang', x: START } : { ...c, weaponId: 'cannon', x },
      );
      const action = { type: 'shoot', facing: 1, angle: 60, power: 0.5 } as const;
      const { events } = expectOk(applyAction(leanFor(state, 60), terrain, action));
      const isTold = events.some(
        (event) => event.type === 'missile' && event.bonusAt !== undefined,
      );
      const [hit] = events.flatMap((event) => (event.type === 'damage' ? [event] : []));
      expect([isTold, hit?.isBonus ?? false]).toEqual([wind !== 0, wind !== 0]);
      return hit?.amount ?? 0;
    };
    // The cannon's owner takes 1.01 of the 180.
    expect(hurt(0)).toBeLessThanOrEqual(182);
    expect(hurt(2)).toBeGreaterThan(190);
    expect(hurt(3)).toBeGreaterThan(hurt(2));
  });

  /** What the players are told; see the three parts in `curl.ts`. On level ground, in a full wind. */
  const work = (angle: number, power: number, wind: number) => {
    const [sin, cos] = [Math.sin((angle * Math.PI) / 180), Math.cos((angle * Math.PI) / 180)];
    const isAlong = wind > 0;
    // From the middle of the shooter's body, a little above the feet.
    const across = isAlong
      ? 3000 * power ** 2 * sin * cos - 100
      : 5000 * power ** 2 * sin * cos + 65;
    const height = isAlong ? 2100 * power ** 2 * sin ** 2 + 25 : 2500 * power ** 2 * sin ** 2 - 125;
    const pace = 2000 * power * (isAlong ? Math.sqrt(cos ** 2 + 0.16 * sin ** 2) : cos);
    const glide = height + 150 * Math.abs(wind) * (height / (0.7 * pace)) ** 2;
    return isAlong ? across + glide : across - glide;
  };
  it.each([
    [40, 0.5, 3],
    [60, 0.5, 3.5],
    [70, 0.5, 4],
    [40, 0.7, -3.5],
    [50, 0.6, -3],
    [60, 0.7, -4],
  ])('lands where players work it out: %d degrees, power %d, wind %d', (angle, power, wind) => {
    // Its hole reaches 70 pixels to each side.
    expect(Math.abs(fly(angle, power, wind).landing - work(angle, power, wind))).toBeLessThan(60);
  });
});

/** The way of the first missile, fired from 800 on ground of 400. */
const follow = (weaponId: string, angle: number, power: number, wind: number, enemyX = 20) => {
  const terrain = createTerrain(4000);
  const state = { ...startMatch(terrain, 1, 2), wind };
  state.characters = state.characters.map((c) => ({
    ...c,
    weaponId,
    x: c.id === 'p0' ? 800 : enemyX,
  }));
  const action = { type: 'shoot', facing: 1, angle, power } as const;
  const { events } = expectOk(applyAction(leanFor(state, angle), terrain, action));
  const [missile] = events.flatMap((event) => (event.type === 'missile' ? [event] : []));
  if (!missile) throw new Error('No missile');
  return { ...missile, end: missile.path.at(-1), hurt: events.some((e) => e.type === 'damage') };
};

it('drops the gravity dagger from the top of its way, whatever the wind', () => {
  const { path, end } = follow('gravitydagger', 45, 0.6, 5);
  expect(end).toEqual(follow('gravitydagger', 45, 0.6, -5).end);
  const top = Math.min(...path.map(({ y }) => y));
  const topX = path.find(({ y }) => y - top < 0.5)?.x ?? NaN;
  expect(Math.abs((end?.x ?? NaN) - topX)).toBeLessThan(40);
  const plain = land(45, 60) + 800 - (path[0]?.x ?? NaN);
  expect(((end?.x ?? NaN) - (path[0]?.x ?? NaN)) / plain).toBeCloseTo(0.5, 1);
});

it('digs a deep hole with the gravity dagger, and four times in one place with its special shot', () => {
  const dig = (usedItems: string[]) => {
    const terrain = createTerrain(4000);
    const state = startMatch(terrain, 1, 2);
    state.characters = state.characters.map((c) => ({
      ...c,
      weaponId: 'gravitydagger',
      usedItems: c.id === 'p0' ? usedItems : [],
      x: c.id === 'p0' ? 800 : 20,
    }));
    const action = { type: 'shoot', facing: 1, angle: 60, power: 0.6 } as const;
    const { craters } = expectOk(applyAction(leanFor(state, 60), terrain, action)).state;
    const [first] = craters;
    if (!first) throw new Error('No hole');
    const depth = [0, 60].map((aside) => {
      let y = GROUND;
      while (!isGround(terrain, first.x + aside, y)) y++;
      return y - GROUND;
    });
    return { xs: craters.map(({ x }) => x).sort((a, b) => a - b), depth };
  };
  expect(dig([]).depth[0]).toBeGreaterThan(45);
  expect(dig([]).depth[1]).toBe(0);
  // A hexagon that lies on one of its sides: the floor is level, a fifth as wide as all of it.
  const weapon = WEAPONS.find(({ id }) => id === 'gravitydagger');
  if (!weapon) throw new Error('No tetris gun');
  const crater = { ...weapon.crater, art: '', x: 0, y: 0, lift: 0 };
  const { radiusX, radiusY } = crater;
  const isDug = (x: number, y: number) => isInCrater(crater, x, y);
  expect([-0.18, 0, 0.18].map((share) => isDug(share * radiusX, radiusY))).toEqual([
    true,
    true,
    true,
  ]);
  expect(isDug(0.25 * radiusX, radiusY)).toBe(false);
  expect([isDug(radiusX, 0), isDug(radiusX + 1, 0)]).toEqual([true, false]);
  // Four in a bundle, until the first is out of signal; then they fall one after the other.
  const terrain = createTerrain(4000);
  const state = startMatch(terrain, 1, 2);
  state.characters = state.characters.map((c) => ({
    ...c,
    weaponId: 'gravitydagger',
    usedItems: [SPECIAL_ITEM],
  }));
  const shot = { type: 'shoot', facing: 1, angle: 60, power: 0.6 } as const;
  const { events } = expectOk(applyAction(state, terrain, shot));
  const signals = events.flatMap((event) =>
    event.type === 'missile' && event.signal ? [event.signal] : [],
  );
  expect(signals.map(({ isFirst }) => isFirst)).toEqual([true, false, false, false]);
  expect(new Set(signals.map(({ lostAt }) => lostAt)).size).toBe(1);
  expect(signals.map(({ lostAt, fallsAt }) => fallsAt - lostAt)).toEqual([250, 400, 550, 700]);
  // All four in one place, each deeper.
  const special = dig([SPECIAL_ITEM]);
  expect(special.xs).toHaveLength(4);
  expect(new Set(special.xs).size).toBe(1);
  expect(special.depth[0]).toBeGreaterThan(120);
  expect(special.depth[1]).toBe(0);
});

describe('the marbles', () => {
  /** How often one comes down and goes up again. */
  const countBounces = (path: { y: number }[]) => {
    const ups = path.slice(1).map(({ y }, index) => y < (path[index]?.y ?? y));
    return ups.filter((isUp, index) => index > 0 && isUp && !ups[index - 1]).length;
  };

  it('bounce three times, or until their time is up', () => {
    const low = follow('marbles', 45, 0.2, 0);
    expect(countBounces(low.path)).toBe(3);
    expect(low.bouncesAt).toHaveLength(3);
    expect(low.end?.y).toBeGreaterThan(395);
    const high = follow('marbles', 60, 0.7, 0);
    expect(countBounces(high.path)).toBe(2);
    // It rises for 1.5 s and falls as long.
    expect(high.duration).toBeGreaterThan(5400);
    expect(high.duration).toBeLessThan(5700);
  });

  it('dig more with what makes others hurt more', () => {
    const weapon = WEAPONS.find(({ id }) => id === 'marbles');
    const [shooter] = startMatch(createTerrain(), 1, 2).characters;
    if (!weapon || !shooter) throw new Error('No marbles');
    const plan = (...usedItems: string[]) => {
      const { crater, damageShare, volleyDamage } = planShot({ ...shooter, usedItems }, weapon);
      return { area: crater.radiusX * crater.radiusY, damage: damageShare * volleyDamage };
    };
    const plain = plan();
    expect(plan('damage50').damage).toBe(plain.damage);
    expect(plan('damage50').area / plain.area).toBeCloseTo(1.5, 1);
    expect(plan('power').damage).toBe(plain.damage);
    expect(plan('power').area / plain.area).toBeGreaterThan(1.5);
    expect(plan('special', 'damage50').area / plan('special').area).toBeCloseTo(1.5, 1);
    // A nuke is no marble.
    expect(plan('nuclear', 'damage50').damage).toBe(plan('nuclear').damage * 1.5);
  });

  it('explode on whoever they meet after a bounce', () => {
    const alone = follow('marbles', 45, 0.4, 0);
    const ys = alone.path.map(({ y }) => y);
    const touches = ys.flatMap((y, index) =>
      index > 1 && y < (ys[index - 1] ?? y) && (ys[index - 1] ?? y) >= (ys[index - 2] ?? y)
        ? [index]
        : [],
    );
    const second = touches[1] ?? NaN;
    const met = follow('marbles', 45, 0.4, 0, Math.round(alone.path[second]?.x ?? NaN));
    expect(met.hurt).toBe(true);
    expect(met.path.length).toBeGreaterThan(touches[0] ?? NaN);
    expect(met.path.length).toBeLessThanOrEqual(second + 2);
  });
});

it.each(['cannon', 'dynamite', 'gun', 'paper', 'hammer', 'flyingdagger', 'gravitydagger'])(
  'leaves a hole below someone hit from right above with the %s',
  (weaponId) => {
    const terrain = createTerrain(4000);
    const state = startMatch(terrain, 1, 2);
    const x = Math.round(follow('gravitydagger', 60, 0.6, 0).end?.x ?? NaN);
    state.characters = state.characters.map((c) => ({
      ...c,
      weaponId: 'gravitydagger',
      x: c.id === 'p0' ? 800 : x - 13 * c.facing,
    }));
    const { craters } = expectOk(
      applyAction(leanFor(state, 60), terrain, {
        type: 'shoot',
        facing: 1,
        angle: 60,
        power: 0.6,
      }),
    ).state;
    const weapon = WEAPONS.find(({ id }) => id === weaponId);
    const [at] = craters;
    if (!at || !weapon) throw new Error('No hole');
    expect(at.y).toBeLessThan(395);
    expect(at.y - weapon.crater.lift + weapon.crater.radiusY).toBeGreaterThan(GROUND);
  },
);

/** By the original's table of weapons: pixels per second, radians down, milliseconds. */
it.each([
  ['dragon', 'volley', '0/0@700 -60/-0.03@750 60/0.03@800'],
  ['dragon', 'powerVolley', '0/0@600 -80/-0.04@700 80/0.04@700 -40/-0.02@800 40/0.02@800'],
  [
    'dragon',
    'specialVolley',
    '0/0@600 -90/-0.045@700 90/0.045@700 -30/-0.015@800 30/0.015@800 -60/-0.03@900 60/0.03@900',
  ],
  [
    'dynamite',
    'specialVolley',
    '0/0@700 60/-0.075@730 -30/-0.05@640 45/-0.015@790 -45/0.015@610 30/0.05@760 -60/0.075@670',
  ],
] as const)('fires the %s as the original does: %s', (weaponId, kind, expected) => {
  const launches = WEAPONS.find(({ id }) => id === weaponId)?.[kind] ?? [];
  const shown = launches.map(
    ({ offset, extraPower, delay }) =>
      `${Math.round(extraPower * 2000)}/${Number(((-offset * Math.PI) / 180).toFixed(4))}@${700 + delay}`,
  );
  expect(shown.join(' ').replaceAll('-0/', '0/').replaceAll('/-0@', '/0@')).toBe(expected);
});

/** By the recordings: in pixels from the main missile, so long after that one left. */
it.each([
  {
    weaponId: 'dragon',
    usedItems: [],
    aim: { angle: 65.9, power: 0.47 },
    wind: -3.3,
    time: 2100,
    seen: [
      [-110, 51],
      [87, -160],
    ],
  },
  {
    weaponId: 'dynamite',
    usedItems: ['special'],
    aim: { angle: 50.1, power: 0.436 },
    wind: 1.7,
    time: 1270,
    seen: [
      [-40, -119],
      [-31, 18],
      [-34, -79],
      [28, 92],
      [26, -11],
      [25, 123],
    ],
  },
])('spreads the $weaponId as measured in the original', (shot) => {
  const { weaponId, usedItems, aim, wind, time, seen } = shot;
  const terrain = createTerrain(4000);
  const state = { ...startMatch(terrain, 1, 2), wind };
  const characters = state.characters.map((c) => ({
    ...c,
    weaponId,
    x: c.x + 1000,
    usedItems: c.id === 'p0' ? usedItems : [],
  }));
  const lean = leanFor({ ...state, characters }, aim.angle);
  const { events } = expectOk(applyAction(lean, terrain, { type: 'shoot', facing: 1, ...aim }));
  const missiles = events.filter((event) => event.type === 'missile');
  const start = missiles.find(({ missile }) => missile === 0)?.at ?? NaN;
  const [main, ...others] = missiles
    .sort((a, b) => a.missile - b.missile)
    .map(({ at, duration, path }) => {
      const step = ((time + start - at) / duration) * (path.length - 1);
      const [from, to] = [path[Math.floor(step)], path[Math.ceil(step)]];
      if (!from || !to) throw new Error('Landed too early');
      const share = step % 1;
      return { x: from.x + (to.x - from.x) * share, y: from.y + (to.y - from.y) * share };
    });
  if (!main) throw new Error('Nothing flies');
  expect(others).toHaveLength(seen.length);
  others.forEach(({ x, y }, index) => {
    const [right = NaN, down = NaN] = seen[index] ?? [];
    expect(Math.hypot(x - main.x - right, y - main.y - down)).toBeLessThan(6);
  });
});
