import { estimateDamage, getAbility } from './ability-rules';
import {
  chooseItemSlot,
  getMood,
  getTraitTaste,
  getWeaponTaste,
  type TBotLevel,
  type TBotTrait,
} from './bot-tastes';
import { ABILITY } from './equipment';
import {
  CHARGE_PER_TURN,
  getGaugeItems,
  getItem,
  getItemStrength,
  getVolleyCount,
  hasNuke,
  ITEM_SLOTS,
  MAX_CHARGE,
  MAX_GAUGE,
  planShot,
  SPECIAL_ITEM,
} from './items';
import { TERRAIN } from './map';
import {
  hasItems,
  type TCharacter,
  type TCrater,
  type TMatchAction,
  type TMatchState,
  type TTerrain,
} from './match';
import { applyAction } from './rules';
import { distanceToBody, findPower, getCloseness, guessLanding, limitHit } from './shot';
import { getBonusShare, getExposedShare } from './statuses';
import { isGround } from './terrain';
import { getElevations, type TWeapon, WEAPONS } from './weapons';

type TShotAction = Extract<TMatchAction, { type: 'shoot' }>;
type TTry = { action: TShotAction; elevation: number; miss: number; rank: number };

type TSkill = {
  /** At most how far off it aims at first: share of the power, and degrees. */
  powerError: number;
  angleError: number;
  /** Keeps to an angle and gets better at it from shot to shot, as people do. */
  isLearning: boolean;
  /** How many angles it thinks of. */
  angles: number;
  /** A shot that lands farther from an enemy than this makes it look for a better place. */
  near: number;
  /** How far it thinks of walking, in pixels. Short steps reach the flat top of a cliff without falling off. */
  walks: number[];
  /** The chance to use an item before a shot, and how many it uses at most. */
  itemChance: number;
  items: number;
  /** Pixels farther from the enemy it would aim for each box on the way. */
  boxWorth: number;
  /**
   * How much it prefers a hit worth twice another one, in pixels of a miss: for its weapon, such
   * as long flights of the bee, and for its own character.
   */
  weaponWorth: number;
  traitWorth: number;
  /**
   * The same for a hole that drops the enemy off the map. Without it, it only thinks of health, and
   * does not mind how thin the ground below itself is.
   */
  digWorth: number;
  /** Aims a weapon made for digging at the ground below, however long it takes. */
  digsAlways?: boolean;
  /** How many shots it plays out by the real rules, to fire the one that does the most. */
  rehearsals: number;
  /** At most this many missiles in all of them, as each takes time; see `rehearse`. */
  rehearsedMissiles: number;
  /** For so many of its best shots it plays out the answer of who comes next. */
  replies: number;
  /** The best shot comes first: the angle it feels like in this turn only makes up for these pixels. */
  angleWorth: number;
  /** Reckons with all items of the enemies, and with everyone who fires before its next turn. */
  foresees?: boolean;
  /** The share of its time to think that is gone: from 1 on it takes the best it has. */
  getTimeSpent: () => number;
};

/** From here on it only does what it cannot do without, so that there is time left for its shot. */
const HURRY = 0.5;
/** A bad shot costs more than a moment: only from here on it takes the first that hits. */
const OVERTIME = 1.5;

const SKILLS: Record<TBotLevel, Omit<TSkill, 'getTimeSpent'>> = {
  easy: {
    powerError: 0.06,
    angleError: 3.5,
    isLearning: true,
    angles: 3,
    near: 150,
    walks: [100],
    itemChance: 0.3,
    items: 1,
    boxWorth: 0,
    weaponWorth: 0,
    traitWorth: 40,
    digWorth: 0,
    rehearsals: 0,
    rehearsedMissiles: 0,
    replies: 0,
    angleWorth: 60,
  },
  normal: {
    powerError: 0.04,
    angleError: 2.7,
    isLearning: true,
    angles: 5,
    near: 50,
    walks: [50, 110, 180],
    itemChance: 0.7,
    items: 1,
    boxWorth: 25,
    weaponWorth: 40,
    traitWorth: 40,
    digWorth: 80,
    rehearsals: 0,
    rehearsedMissiles: 0,
    replies: 0,
    angleWorth: 60,
  },
  hard: {
    powerError: 0.008,
    angleError: 0.5,
    isLearning: false,
    angles: 8,
    near: 20,
    walks: [8, 16, 25, 50, 80, 120, 170, 230, 300],
    itemChance: 1,
    items: 3,
    boxWorth: 40,
    weaponWorth: 80,
    traitWorth: 80,
    digWorth: 250,
    rehearsals: 4,
    rehearsedMissiles: 60,
    replies: 2,
    angleWorth: 60,
  },
  nightmare: {
    powerError: 0,
    angleError: 0,
    isLearning: false,
    angles: 14,
    near: 10,
    walks: [8, 16, 25, 50, 80, 120, 170, 230, 300],
    itemChance: 1,
    items: 3,
    boxWorth: 40,
    weaponWorth: 80,
    traitWorth: 80,
    digWorth: 250,
    digsAlways: true,
    rehearsals: 14,
    rehearsedMissiles: 200,
    replies: 3,
    angleWorth: 10,
    foresees: true,
  },
};

const POWER_STEP = 0.05;
/** Of how many angles it then looks closer around the best power. */
const FINE_TRIES = 6;
/** Then it looks closer around the best, twice: far away, 0.01 of power is 30 pixels. */
const FINE_STEPS = [0.01, 0.002];
/** Nobody wants to be this close to their own explosion. */
const DANGER = 130;
/** Walking down farther than this is walking into a hole. */
const HOLE_DEPTH = 45;
/** On a slope this steep, in degrees, it also thinks of firing over its back. */
const STEEP_SLOPE = 25;
/** With no shot at anyone, it opens the way for one with at most so many, each worth so many pixels. */
const DIG_THROUGH = { shots: 3, cost: 60 };
/** The careful keep away this much more, and collectors go out of their way for boxes. */
const TRAIT_SHARE = 1.8;
/**
 * From the lowest angle, 0, to the steepest, 1, what it may feel like. A lob goes over teammates and
 * looks better; thunder fades on a long way.
 */
const LOB = { from: 0.45, to: 1 };
const FLAT = { from: 0, to: 0.4 };
/** Of the pissed, who also value a hole below someone at least so much, unless they are beginners. */
const HIGH = { from: 0.85, to: 1 };
const PISSED_DIG_WORTH = 250;
/** `angleWorth` of those whose character it is to fire high or low. */
const TRAIT_ANGLE_WORTH = 150;
/** A missile this near a teammate may hit it, with a small mistake. */
const PASSING = 60;
/** Pixels off at which it still looks where each missile of a spread lands, and at how many of them. */
const SPREAD = { reach: 90, lines: 5 };
/** Pixels from an enemy at which nearly every explosion does nothing. */
const HARMLESS = 90;
/** Mistakes to try a bouncing shot with, as shares of the largest: up, and more power. */
const SLIPS = [
  [0.5, 0.5],
  [-0.5, -0.5],
  [0.5, -0.5],
  [-0.5, 0.5],
] as const;
/** Pixels off from which on it does not matter how far. */
const LOST = 300;
/** Another place has to be this much better. */
const WORTH_WALKING = 15;

/** The last shot of a bot, for the next one to be better. `error` is what is left of its mistakes. */
export type TBotShot = {
  x: number;
  wind: number;
  facing: 1 | -1;
  elevation: number;
  power: number;
  error: number;
};
/** What is left of the mistakes after one more shot just like the last. The user's idea; a guess. */
const LEARNING = 0.3;
/** How much of something new makes a bot as bad as at first: pixels walked, wind, degrees, power. */
const NEWS = { x: 150, wind: 1.5, elevation: 20, power: 0.4 };
const getError = (last: TBotShot | undefined, next: Omit<TBotShot, 'error'>): number => {
  if (last?.facing !== next.facing) return 1;
  const news = (['x', 'wind', 'elevation', 'power'] as const).reduce(
    (sum, key) => sum + Math.abs(next[key] - last[key]) / NEWS[key],
    0,
  );
  return Math.min(1, last.error * LEARNING + news);
};

/** The fan's shots are weak, but dig on in the hole of the one before; the others leave large holes. */
const DIGGERS = ['fan', 'marbles', 'gravitydagger'];

const isAlive = ({ health }: TCharacter): boolean => health > 0;
const countItems = ({ items }: TCharacter): number => items.filter(Boolean).length;
/** Whether the teammate who plays next has fewer items, and so more use for a box. */
const isMateInNeed = ({ mode, characters }: TMatchState, bot: TCharacter): boolean => {
  // They stand in order of play.
  const next = characters.find((c) => isAlive(c) && c.team === bot.team && c.id !== bot.id);
  return hasItems(mode) && next !== undefined && countItems(next) < countItems(bot);
};
const toElevation = (angle: number, facing: 1 | -1) => (facing === 1 ? angle : 180 - angle);
const toAngle = (elevation: number, facing: 1 | -1) => (facing === 1 ? elevation : 180 - elevation);

/** How much more than its damage a hit is worth, for what it adds or what the target suffers from. */
const NEW_STATUS_WORTH = 1.2;
const getHitWorth = (bot: TCharacter, enemy: TCharacter, { inflicts }: TWeapon): number =>
  getExposedShare(enemy) *
  getBonusShare(bot, enemy) *
  (inflicts && !enemy.statuses[inflicts] ? NEW_STATUS_WORTH : 1);

/** More shots than this to dig someone out are too many. */
const DIG_PATIENCE = 3;

/**
 * How much of the ground below an enemy a hole takes, as a share of all of it: from 1 on nothing
 * is left to stand on. Undefined over ground that never breaks.
 */
const measureGround = ({ width, height, cells }: TTerrain, { x, y }: TCharacter) => {
  /** By row from the feet down, how much ground there is above it. */
  const above = [0];
  for (let row = y; row < height; row++) {
    const cell = cells[row * width + x];
    if (cell === TERRAIN.SOLID) return undefined;
    above.push((above.at(-1) ?? 0) + Number(cell === TERRAIN.DESTRUCTIBLE));
  }
  const total = above.at(-1) ?? 0;
  return (at: { x: number; y: number }, crater: Omit<TCrater, 'x' | 'y'>): number => {
    const across = (x - at.x) / crater.radiusX;
    if (Math.abs(across) >= 1) return 0;
    const reach = crater.radiusY * Math.sqrt(1 - across ** 2);
    const middle = at.y - crater.lift - y;
    const read = (row: number) => above[Math.min(height - y, Math.max(0, Math.round(row)))] ?? 0;
    return (read(middle + reach) - read(middle - reach)) / Math.max(1, total);
  };
};

type TAimOptions = {
  /** Quicker, to compare places, or finer, for whoever is hard to hit, such as right above. */
  care?: 'rough' | 'plain' | 'fine';
  /** Not for a special shot that would miss. */
  willUseSpecial?: boolean;
  /** Only to compare places, never for a shot it fires: follows a boomerang in larger steps. */
  isGuess?: boolean;
  /** Whose angle it would rather keep. */
  last?: TBotShot | undefined;
  /** Only right at the enemies, which is quick, or only by the steps of angle and power. */
  way?: 'straight' | 'steps';
  /** Would rather come down from as high as it can. */
  isSteep?: boolean;
  /** How many shots it would fire at the ground in its way before the one that hits. */
  digs?: number;
};

/** The best shot from here, with how far from an enemy it lands. */
const aim = (
  state: TMatchState,
  terrain: TTerrain,
  bot: TCharacter,
  skill: TSkill,
  trait: TBotTrait | undefined,
  {
    care: wantedCare = 'plain',
    willUseSpecial = true,
    isGuess = false,
    last,
    way,
    isSteep = false,
    digs = 0,
  }: TAimOptions = {},
) => {
  const care = skill.getTimeSpent() < (wantedCare === 'fine' ? HURRY : 1) ? wantedCare : 'rough';
  const isRough = care === 'rough';
  const angles = Math.ceil(skill.angles * { rough: 0.5, plain: 1, fine: 2 }[care]);
  const powerStep = care === 'fine' ? POWER_STEP / 2 : POWER_STEP;
  const weapon = WEAPONS.find(({ id }) => id === bot.weaponId);
  const others = state.characters.filter((c) => isAlive(c) && c.id !== bot.id);
  const enemies = others.filter(({ team }) => team !== bot.team);
  const friends = [bot, ...others.filter(({ team }) => team === bot.team)];
  if (!weapon || enemies.length === 0) return undefined;

  // It will use its special shot before it fires.
  const willUse = willUseSpecial && bot.charge >= MAX_CHARGE ? [SPECIAL_ITEM] : [];
  const shot = planShot({ ...bot, usedItems: [...bot.usedItems, ...willUse] }, weapon);
  const needsBox = hasItems(state.mode)
    ? countItems(bot) < ITEM_SLOTS
    : state.gauges[bot.team] < MAX_GAUGE;
  const isCollector = trait === 'collector';
  const wantsBox = needsBox && (isCollector || !isMateInNeed(state, bot));
  const boxWorth = wantsBox ? skill.boxWorth * (isCollector ? TRAIT_SHARE : 1) : 0;

  const danger = DANGER * (trait === 'careful' ? TRAIT_SHARE : 1);
  const mateShare = Math.max(0, 1 + getAbility(bot, ABILITY.friendlyFire) / 100);
  const volleys = shot.starts.length;
  const damage =
    volleys *
    shot.missiles
      .slice(0, shot.missiles.length / volleys)
      .reduce((sum, launch) => sum + limitHit(sum, launch.damage * shot.damageShare), 0);
  const volleyDamage = shot.volleyDamage * shot.damageShare;
  const worths = enemies.map((enemy) => {
    const effect =
      estimateDamage(volleyDamage, { state, shooter: bot, target: enemy, shot }) / volleyDamage;
    return {
      enemy,
      hit: getHitWorth(bot, enemy, weapon) * getWeaponTaste(state, bot, enemy) * effect,
      damage: damage * effect,
      effect,
      ground: skill.digWorth > 0 ? measureGround(terrain, enemy) : undefined,
      liking: (getTraitTaste(state, bot, enemy, trait) - 1) * skill.traitWorth,
    };
  });
  // Each goes on where the one before it left off: a volley, and what flies the same way in one.
  const holes = Math.max(
    shot.starts.length,
    shot.missiles.filter(({ offset, crater }) => offset === 0 && !crater).length,
  );
  /** What a hole there is worth against this enemy, if digging is the shorter way to win. */
  const getDigWorth = (
    { enemy, damage: hurt, ground }: (typeof worths)[number],
    point: { x: number; y: number },
  ): number => {
    const share = (ground?.(point, shot.crater) ?? 0) * holes;
    if (share >= 1) return skill.digWorth;
    // Whoever plays it out sees what it is worth. The pissed dig for its own sake.
    if (trait === 'pissed') return Math.max(skill.digWorth, PISSED_DIG_WORTH) * share;
    if (skill.digsAlways && DIGGERS.includes(weapon.id)) return skill.digWorth * share;
    const isShorter = share > 0 && 1 / share < Math.min(DIG_PATIENCE, enemy.health / hurt);
    return isShorter ? (skill.digWorth * share) / 2 : 0;
  };
  /** Nobody fires at the same angle turn after turn. */
  const mood = getMood(state, bot, 'angle');
  const isFlat = weapon.flightFade !== undefined || trait === 'direct';
  const { from, to } = isFlat ? FLAT : trait === 'pissed' ? HIGH : LOB;
  // Whose character it is to fire that way gives up more for it.
  const angleWorth =
    trait === 'pissed' || trait === 'direct' ? TRAIT_ANGLE_WORTH : skill.angleWorth;
  const wantedHeight = from + (to - from) * mood;
  const isSpread = shot.missiles.some(({ offset }) => offset !== 0);
  const volley = shot.missiles.slice(0, shot.missiles.length / volleys);
  const ways = volley.filter(
    (one, index) =>
      index === volley.findIndex((o) => o.offset === one.offset && o.extraPower === one.extraPower),
  );
  const every = Math.max(1, ways.length / SPREAD.lines);
  const lines = Array.from(
    { length: Math.ceil(ways.length / every) },
    (_, index) => ways.slice(Math.floor(index * every))[0],
  ).flatMap((line) => line ?? []);
  /**
   * What all missiles of a spread do, in health: together on one, or apart on more of them, or on the
   * ground they stand on. No angle is the best for that everywhere.
   */
  const getSpreadWorth = (shooter: TCharacter, aimed: { angle: number; power: number }): number => {
    const points = lines.flatMap(
      (line) =>
        guessLanding(state, terrain, shooter, weapon, shot, aimed, { line, isGuess: true }) ?? [],
    );
    const hits = points.filter(({ isHit }) => isHit);
    const each = damage / volleys / lines.length;
    const getLoss = (target: TCharacter, effect: number): number => {
      const hurt = hits.reduce(
        (sum, point) =>
          sum +
          limitHit(sum, each * effect * point.share * getCloseness(point, target, shot.crater)),
        0,
      );
      const loss = Math.min(target.health, hurt * volleys);
      return loss + (loss >= target.health ? KILL_WORTH : 0);
    };
    const gain = worths.reduce((sum, { enemy, effect, ground }) => {
      const dug = hits.reduce((all, point) => all + (ground?.(point, shot.crater) ?? 0), 0);
      const share = Math.min(1, dug * volleys);
      const drop = share < 1 ? share * enemy.health * DIG_SHARE.other : enemy.health + KILL_WORTH;
      return sum + Math.max(getLoss(enemy, effect), ground ? drop : 0);
    }, 0);
    const own = friends.reduce((sum, friend) => sum + getLoss(friend, 1), 0);
    return gain - own * FRIEND_WORTH;
  };

  let best: TTry | undefined;
  /** The best at each angle, for whoever plays them out. */
  const tries = new Map<string, TTry>();
  const triesWanted = isRough ? 0 : Math.max(skill.rehearsals, care === 'fine' ? FINE_TRIES : 0);
  const getTries = () => [...tries.values()].sort((a, b) => a.rank - b.rank).slice(0, triesWanted);
  /** The one that catches the most boxes, for when nobody can be hit. */
  let forBoxes: { action: TShotAction; elevation: number; worth: number } | undefined;
  type TPoint = NonNullable<ReturnType<typeof guessLanding>>;
  /** In pixels from what it wants, with what else speaks against it. */
  const getMiss = (point: TPoint): number => {
    const toEnemy = Math.min(
      ...worths.map((worth) => {
        const { enemy, hit, liking } = worth;
        const distance = distanceToBody(point, enemy);
        const liked = (point.share * hit - 1) * skill.weaponWorth + liking;
        // Whoever it likes to hit is no reason to miss somebody else.
        const wanted = distance <= skill.near ? liked : Math.min(0, liked);
        return distance - wanted - getDigWorth(worth, point);
      }),
    );
    const tooNear = Math.max(
      ...friends.map(
        (friend) =>
          Math.max(
            0,
            danger - Math.min(...[point, ...point.holes].map((at) => distanceToBody(at, friend))),
          ) * (friend === bot ? 1 : mateShare),
      ),
    );
    return (
      toEnemy +
      tooNear * 2 +
      Math.max(0, PASSING - point.clearance) +
      point.digs * DIG_THROUGH.cost -
      point.boxes * boxWorth
    );
  };
  /** How much worse a shot gets with mistakes as this bot makes them: a bounce makes them larger. */
  const getDoubt = (facing: 1 | -1, elevation: number, power: number, miss: number): number => {
    if (!weapon.bounce || shot.isNuke || skill.powerError === 0) return 0;
    const worse = SLIPS.map(([up, more]) => {
      const point = guessLanding(state, terrain, { ...bot, facing }, weapon, shot, {
        angle: toAngle(elevation + up * skill.angleError, facing),
        power: Math.min(1, power * (1 + more * skill.powerError)),
      });
      return point?.isHit ? Math.min(LOST, Math.max(0, getMiss(point) - miss)) : LOST;
    });
    return worse.reduce((sum, one) => sum + one, 0) / worse.length;
  };
  const consider = (facing: 1 | -1, elevation: number, power: number) => {
    const angle = toAngle(elevation, facing);
    const shooter = { ...bot, facing };
    const point = guessLanding(
      state,
      terrain,
      shooter,
      weapon,
      shot,
      { angle, power },
      { isGuess, digs },
    );
    if (!point) return;
    if (needsBox && point.boxes > 0) {
      const isSafe = !point.isHit || friends.every((c) => distanceToBody(point, c) > danger);
      const worth = isSafe ? point.boxes : 0;
      if (worth > (forBoxes?.worth ?? 0)) {
        forBoxes = { action: { type: 'shoot', facing, angle, power }, elevation, worth };
      }
    }
    if (!point.isHit) return;
    const miss = getMiss(point);
    const [lowest, highest] = getElevations(weapon, bot.slope, facing, bot.abilities);
    const liked = isSpread ? elevation : lowest + (highest - lowest) * wantedHeight;
    const kept = last?.facing === facing ? last.elevation : liked;
    const wanted = isSteep ? highest : kept;
    let rank = miss + (Math.abs(elevation - wanted) / (highest - lowest)) * angleWorth;
    if (isSpread && !isGuess && miss < SPREAD.reach) {
      rank -= getSpreadWorth(shooter, { angle, power });
    }
    const known = tries.get(`${facing} ${elevation}`);
    // Only for those that would be chosen without it, as it takes time.
    if (!known || rank < known.rank) rank += getDoubt(facing, elevation, power, miss);
    const tried: TTry = { action: { type: 'shoot', facing, angle, power }, elevation, miss, rank };
    if (!known || rank < known.rank) tries.set(`${facing} ${elevation}`, tried);
    if (!best || rank < best.rank) best = tried;
  };

  for (const facing of [1, -1] as const) {
    const isTurnedAway = !enemies.some(({ x }) => (x - bot.x) * facing >= 0);
    // A boomerang thrown against the wind comes back to those behind.
    const comesBack = weapon.curl && !shot.isNuke && state.wind * facing < 0;
    if (isTurnedAway && !comesBack && Math.abs(bot.slope) < STEEP_SLOPE) continue;
    const [lowest, highest] = getElevations(weapon, bot.slope, facing, bot.abilities);
    const elevations = Array.from(
      { length: angles },
      (_, step) => lowest + ((highest - lowest) * (step + mood)) / angles,
    );
    // The longest flight, which is what the bee needs.
    if (weapon.flightShares && !isRough) elevations.push(highest);
    if (last?.facing === facing && last.elevation >= lowest && last.elevation <= highest) {
      elevations.push(last.elevation);
    }
    // Right at each enemy: a gap in the ground may be narrower than the steps of angle and power.
    const straight = way === 'steps' ? 0 : skill.angles * 2;
    for (let step = 0; step < straight; step++) {
      if (best && skill.getTimeSpent() >= OVERTIME) break;
      const elevation = lowest + ((highest - lowest) * (step + mood)) / straight;
      const shooter = { ...bot, facing };
      for (const enemy of enemies) {
        const angle = toAngle(elevation, facing);
        const power = findPower(shooter, weapon, shot, state.wind, angle, enemy);
        if (power !== undefined) consider(facing, elevation, power);
      }
    }
    for (const elevation of way === 'straight' ? [] : elevations) {
      if (best && skill.getTimeSpent() >= OVERTIME) break;
      for (let power = 0.15; power <= 1; power += powerStep) consider(facing, elevation, power);
    }
  }
  for (const step of isRough ? FINE_STEPS.slice(0, 1) : FINE_STEPS) {
    for (const around of new Set([...(best ? [best] : []), ...getTries()])) {
      for (let offset = -4; offset <= 4; offset++) {
        const power = around.action.power + offset * step;
        if (power > 0 && power <= 1) consider(around.action.facing, around.elevation, power);
      }
    }
  }
  return (
    best && {
      forBoxes,
      ...best,
      tries: getTries(),
      missiles: shot.missiles.length,
      effort: shot.missiles.length * (shot.isHoming ? HOMING_EFFORT : 1),
      weapon,
    }
  );
};

/** How many pixels of ground there are below a character; undefined when some of it never breaks. */
const countGround = ({ width, height, cells }: TTerrain, x: number, y: number) => {
  let count = 0;
  for (let row = y; row < height; row++) {
    const cell = cells[row * width + x];
    if (cell === TERRAIN.SOLID) return undefined;
    count += Number(cell === TERRAIN.DESTRUCTIBLE);
  }
  return count;
};

/** Ground that breaks no sooner than this is firm enough. */
const FIRM = 3;

/** How deep an enemy's next shot could dig. Whoever foresees knows what its items add. */
const getDigDepth = (state: TMatchState, enemy: TCharacter, foresees: boolean): number => {
  const weapon = WEAPONS.find(({ id }) => id === enemy.weaponId);
  if (!weapon) return 0;
  const special = enemy.charge + CHARGE_PER_TURN >= MAX_CHARGE ? [SPECIAL_ITEM] : [];
  const held = hasItems(state.mode)
    ? enemy.items.flatMap((item) => item ?? [])
    : getGaugeItems(state.gauges[enemy.team]);
  // A nuke replaces the shot of the weapon, which may dig deeper.
  const choices = foresees ? [held, held.filter((item) => !hasNuke([item]))] : [[]];
  return Math.max(
    ...choices.map((items) => {
      const shot = planShot({ ...enemy, usedItems: [...special, ...items] }, weapon);
      const depths = shot.missiles.map(({ offset, crater = shot.crater }) => ({
        offset,
        depth: crater.radiusY - crater.lift,
      }));
      // Those that fly the same way dig on where the one before left off.
      const inLine = depths.reduce((sum, { offset, depth }) => sum + (offset ? 0 : depth), 0);
      return Math.max(inLine, ...depths.map(({ depth }) => depth));
    }),
  );
};

/**
 * How many shots of the best digger someone's ground takes until it is gone, at most `FIRM`. For
 * whoever foresees, rounds: teams take turns, so as many enemies fire until its next turn as its
 * own team has living members.
 */
const getFooting = (
  state: TMatchState,
  terrain: TTerrain,
  target: TCharacter,
  { foresees = false }: TSkill,
): number => {
  const ground = countGround(terrain, target.x, target.y);
  if (ground === undefined) return FIRM;
  const living = state.characters.filter((c) => isAlive(c) && !c.monsterId);
  const depths = living
    .filter(({ team }) => team !== target.team)
    .map((enemy) => getDigDepth(state, enemy, foresees));
  const shots = foresees ? living.filter(({ team }) => team === target.team).length : 0;
  // They play in this order.
  const round = Array.from({ length: shots }, (_, index) => depths[index % depths.length] ?? 0);
  const depth = foresees ? round.reduce((sum, one) => sum + one, 0) : Math.max(0, ...depths);
  return Math.min(FIRM, Math.ceil(ground / Math.max(1, depth)));
};

/** A walk to a place with a better shot. Never into a hole, onto thinner ground, or off the map. */
const findWalk = (
  state: TMatchState,
  terrain: TTerrain,
  bot: TCharacter,
  skill: TSkill,
  trait: TBotTrait | undefined,
  missHere: number,
  /** Only to a place at least this good. */
  wanted = Infinity,
): TMatchAction | undefined => {
  const footing = skill.digWorth > 0 ? getFooting(state, terrain, bot, skill) : 0;
  const places: { walk: TMatchAction; there: TCharacter; after: TMatchState }[] = [];
  // The nearest first, until one is good enough. A way that ends in a hole is not tried further.
  const open = new Set<1 | -1>([1, -1]);
  const walks = [...skill.walks.filter((walk) => walk < bot.stamina), bot.stamina];
  for (const distance of walks.filter((walk) => walk > 0)) {
    for (const direction of [...open]) {
      const walk: TMatchAction = { type: 'move', direction, distance };
      // Walking never changes the terrain, so it can be tried out.
      const tried = applyAction(state, terrain, walk);
      const there = tried.ok ? tried.state.characters.find(({ id }) => id === bot.id) : undefined;
      const isSafe =
        tried.ok &&
        !tried.events.some(({ type }) => type === 'fall') &&
        there &&
        isAlive(there) &&
        there.x !== bot.x &&
        there.y - bot.y <= HOLE_DEPTH;
      if (!isSafe) {
        open.delete(direction);
        continue;
      }
      if (footing > 0 && getFooting(tried.state, terrain, there, skill) < footing) continue;
      places.push({ walk, there, after: tried.state });
    }
  }
  let best: { walk: TMatchAction; miss: number } | undefined;
  for (const way of ['straight', 'steps'] as const) {
    for (const { walk, there, after } of places) {
      // There is no shot to save time for when nothing can be hit from here.
      if (skill.getTimeSpent() >= (missHere <= HARMLESS ? HURRY : 1)) break;
      const miss =
        aim(after, terrain, there, skill, trait, { care: 'rough', isGuess: true, way })?.miss ??
        Infinity;
      if (miss < (best?.miss ?? missHere - WORTH_WALKING)) best = { walk, miss };
      if (best && best.miss <= skill.near) return best.walk;
    }
  }
  if (wanted < Infinity) return best && best.miss <= wanted ? best.walk : undefined;
  if (best || missHere < Infinity) return best?.walk;

  // Nothing can be hit from anywhere near: at least it comes closer.
  const [nearest] = state.characters
    .filter((c) => isAlive(c) && c.team !== bot.team)
    .sort((a, b) => Math.abs(a.x - bot.x) - Math.abs(b.x - bot.x));
  if (!nearest) return undefined;
  const walk: TMatchAction = {
    type: 'move',
    direction: nearest.x > bot.x ? 1 : -1,
    distance: Math.min(skill.walks[0] ?? 0, bot.stamina),
  };
  const tried = applyAction(state, terrain, walk);
  if (!tried.ok || tried.events.some(({ type }) => type === 'fall')) return undefined;
  const there = tried.state.characters.find(({ id }) => id === bot.id);
  if (!there || there.x === bot.x) return undefined;
  return footing > 0 && getFooting(tried.state, terrain, there, skill) < footing ? undefined : walk;
};

/** For whoever plays its shots out: a kill is worth this much health, and a friend's twice an enemy's. */
const KILL_WORTH = 400;
const FRIEND_WORTH = 2;
/** Taking all the ground from below someone is as good as all its health, and half as good by the way. */
const DIG_SHARE = { digger: 1, other: 0.5 };
/** Health a digger gives for each pixel an enemy goes down, where it loses its aim. */
const DROP_WORTH = 1;
/** The same the pissed give for each degree an enemy leans otherwise after it: it has to aim anew. */
const TILT_WORTH = 3;
/** About how many plain missiles take as long to follow as one that homes in. */
const HOMING_EFFORT = 3;
/** With every item one shot can have a hundred, which is enough whatever it hits. */
const OVERKILL = 60;
/** Damage +15 % and less, POWER and guided: a guess. */
const JUNK_STRENGTH = 1.15;
/** Of how many angles it thinks to see whether someone could hit from somewhere: half of these. */
const GLANCE = { angles: 6 };
/** Those that bounce or turn around are followed in smaller steps, which takes four times as long. */
const isSlow = (weaponId: string): boolean =>
  WEAPONS.some(({ id, bounce, curl }) => id === weaponId && (bounce ?? curl) !== undefined);
/** Those next to each other are hit together: a step apart has to save this much health. */
const WORTH_SPREADING = 40;
/** How far to walk for that. */
const SPREAD_WALKS = [60, 100, 150, 210];
/** How far to walk for firmer ground. */
const FIRM_WALKS = [30, 60, 100, 150, 210, 300];
/** Any enemy may hit anyone, but not all of the time. */
const THREAT_SHARE = 0.5;
/** Pixels that a body adds to how far a hole reaches. */
const BODY_WIDTH = 20;

/** The most health one plain or special shot of an enemy could take from a team, by where it stands. */
const getThreat = (state: TMatchState, team: TCharacter['team']): number => {
  const ours = state.characters.filter((c) => isAlive(c) && c.team === team);
  const worst = state.characters
    .filter((c) => isAlive(c) && c.team !== team)
    .map((enemy) => {
      const weapon = WEAPONS.find(({ id }) => id === enemy.weaponId);
      if (!weapon || enemy.monsterId) return 0;
      // Its turn, when it comes, adds some.
      const gain = enemy.id === state.activeId ? 0 : CHARGE_PER_TURN;
      const isSpecial = enemy.charge + gain >= MAX_CHARGE;
      const { radiusX, radiusY } = isSpecial ? weapon.specialCrater : weapon.crater;
      const damage = (isSpecial ? weapon.specialVolley : weapon.volley).reduce(
        (sum, one) => sum + limitHit(sum, one.damage),
        0,
      );
      const losses = ours.map((target) =>
        ours.reduce((sum, c) => {
          const across = (c.x - target.x) / (radiusX + BODY_WIDTH);
          const down = (c.y - target.y) / (radiusY + BODY_WIDTH);
          const closeness = Math.max(0, 1 - across ** 2 - down ** 2);
          const hurt = estimateDamage(
            damage * closeness * getExposedShare(c),
            { state, shooter: enemy, target: c, shot: { isNuke: false, isSpecial } },
            closeness,
          );
          return sum + (hurt >= c.health ? c.health + KILL_WORTH : hurt);
        }, 0),
      );
      return Math.max(0, ...losses);
    });
  return Math.max(0, ...worst);
};

/** The health a team loses to the best answer of whoever comes next. */
const playReply = (
  state: TMatchState,
  terrain: TTerrain,
  team: TCharacter['team'],
  skill: TSkill,
): number => {
  const next = state.characters.find(({ id }) => id === state.activeId);
  if (state.winner || !next || next.team === team || next.monsterId || !isAlive(next)) return 0;
  const reply = aim(state, terrain, next, { ...skill, ...GLANCE }, undefined, {
    care: 'rough',
    willUseSpecial: false,
  });
  if (!reply) return 0;
  const result = applyAction(state, { ...terrain, cells: terrain.cells.slice() }, reply.action);
  if (!result.ok) return 0;
  return state.characters.reduce((sum, before) => {
    if (before.team !== team || !isAlive(before)) return sum;
    const health = result.state.characters.find(({ id }) => id === before.id)?.health ?? 0;
    return sum + before.health - health + (health > 0 ? 0 : KILL_WORTH);
  }, 0);
};

/** A walk away from teammates whom the same shot would hit, to where it can still hit someone. */
const findSpace = (
  state: TMatchState,
  terrain: TTerrain,
  bot: TCharacter,
  skill: TSkill,
  trait: TBotTrait | undefined,
  missHere: number,
): TMatchAction | undefined => {
  const isAlone = !state.characters.some(
    (c) => isAlive(c) && c.team === bot.team && c.id !== bot.id && Math.abs(c.x - bot.x) < DANGER,
  );
  if (isAlone) return undefined;
  const threat = getThreat(state, bot.team);
  const footing = getFooting(state, terrain, bot, skill);
  const walks = SPREAD_WALKS.filter((distance) => distance <= bot.stamina).flatMap((distance) =>
    ([1, -1] as const).flatMap((direction) => {
      const walk: TMatchAction = { type: 'move', direction, distance };
      const tried = applyAction(state, terrain, walk);
      const there = tried.ok ? tried.state.characters.find(({ id }) => id === bot.id) : undefined;
      if (!tried.ok || !there || !isAlive(there) || there.y - bot.y > HOLE_DEPTH) return [];
      if (getFooting(tried.state, terrain, there, skill) < footing) return [];
      const saved = threat - getThreat(tried.state, bot.team);
      return saved >= WORTH_SPREADING ? [{ walk, saved, there, after: tried.state }] : [];
    }),
  );
  // The shortest of those that save about as much.
  walks.sort((a, b) => b.saved - a.saved || a.walk.distance - b.walk.distance);
  return walks.slice(0, isSlow(bot.weaponId) ? 1 : 3).find(({ there, after }) => {
    const miss =
      aim(after, terrain, there, { ...skill, ...GLANCE }, trait, { care: 'rough', isGuess: true })
        ?.miss ?? Infinity;
    return miss <= Math.max(skill.near, missHere) + WORTH_WALKING;
  })?.walk;
};

/**
 * A walk to where it takes more shots to drop it off the map. It gives up a good shot for that only
 * when the next one could do it.
 */
const findFirmGround = (
  state: TMatchState,
  terrain: TTerrain,
  bot: TCharacter,
  skill: TSkill,
  trait: TBotTrait | undefined,
  missHere: number,
): TMatchAction | undefined => {
  const footing = getFooting(state, terrain, bot, skill);
  if (footing >= FIRM) return undefined;
  const walks = FIRM_WALKS.filter((distance) => distance <= bot.stamina).flatMap((distance) =>
    ([1, -1] as const).flatMap((direction) => {
      const walk: TMatchAction = { type: 'move', direction, distance };
      const tried = applyAction(state, terrain, walk);
      const there = tried.ok ? tried.state.characters.find(({ id }) => id === bot.id) : undefined;
      if (!tried.ok || !there || !isAlive(there)) return [];
      const firmness = getFooting(tried.state, terrain, there, skill);
      return firmness > footing ? [{ walk, firmness, there, after: tried.state }] : [];
    }),
  );
  walks.sort((a, b) => b.firmness - a.firmness || a.walk.distance - b.walk.distance);
  const withShot = walks.slice(0, isSlow(bot.weaponId) ? 1 : 3).find(({ there, after }) => {
    if (skill.getTimeSpent() >= 1) return false;
    const miss =
      aim(after, terrain, there, { ...skill, ...GLANCE }, trait, { care: 'rough', isGuess: true })
        ?.miss ?? Infinity;
    return miss <= Math.max(skill.near, missHere) + WORTH_WALKING;
  });
  return (withShot ?? (footing <= 1 ? walks[0] : undefined))?.walk;
};

/** Small changes to the best one, in power. */
const TOUCHES = [-0.016, -0.008, -0.004, -0.002, 0.002, 0.004, 0.008, 0.016];

/**
 * The shot that does the most, after playing each out on a copy by the rules themselves. When even
 * two would take too long, the first aim, which is without mistakes too, has to do.
 */
const rehearse = (
  state: TMatchState,
  terrain: TTerrain,
  bot: TCharacter,
  { tries, effort }: { tries: readonly TTry[]; effort: number },
  trait: TBotTrait | undefined,
  skill: TSkill,
): (TTry & { worth: number }) | undefined => {
  const { rehearsals, rehearsedMissiles, replies } = skill;
  const affordable = Math.min(rehearsals, Math.floor(rehearsedMissiles / effort));
  if (affordable < 2) return undefined;
  const isPissed = trait === 'pissed';
  const isDigger = isPissed || DIGGERS.includes(bot.weaponId);
  const digShare = isDigger ? DIG_SHARE.digger : DIG_SHARE.other;
  /** What the holes below an enemy that is still there are worth, in health. */
  const judgeHoles = (before: TCharacter, after: TCharacter, dug: TTerrain): number => {
    const tilted = isPissed ? Math.abs(after.slope - before.slope) * TILT_WORTH : 0;
    const dropped = tilted + (isDigger ? Math.max(0, after.y - before.y) * DROP_WORTH : 0);
    const ground = countGround(terrain, before.x, before.y);
    if (!ground) return dropped;
    const left = countGround(dug, after.x, after.y) ?? 0;
    return dropped + Math.max(0, 1 - left / ground) * after.health * digShare;
  };
  const judge = (tried: TTry) => {
    const { action, rank } = tried;
    const copy = { ...terrain, cells: terrain.cells.slice() };
    const result = applyAction(state, copy, action);
    if (!result.ok) return { tried, worth: -Infinity, threat: 0 };
    // Between two that do about the same, the one it would rather fire.
    let worth = -rank / 5;
    for (const before of state.characters.filter(isAlive)) {
      const after = result.state.characters.find(({ id }) => id === before.id);
      const health = after?.health ?? 0;
      const lost = before.health - health + (health > 0 ? 0 : KILL_WORTH);
      if (after && health > 0 && before.team !== bot.team) worth += judgeHoles(before, after, copy);
      worth +=
        before.team === bot.team
          ? -lost * FRIEND_WORTH
          : lost * getTraitTaste(state, bot, before, trait);
    }
    const threat = getThreat(result.state, bot.team) * THREAT_SHARE;
    return { tried, worth: worth - threat, threat, after: { state: result.state, terrain: copy } };
  };
  const pick = (judged: ReturnType<typeof judge>[]) => judged.sort((a, b) => b.worth - a.worth)[0];
  /** As many as there is time for. */
  const go = <TFrom, TTo>(list: readonly TFrom[], run: (one: TFrom) => TTo): TTo[] =>
    list.flatMap((one) => (skill.getTimeSpent() < 1 ? [run(one)] : []));
  const best = pick(go(tries.slice(0, affordable), judge));
  if (!best) return undefined;
  const { action } = best.tried;
  const canTouch = effort * (tries.length + TOUCHES.length) <= rehearsedMissiles;
  const powers = (canTouch ? TOUCHES : [])
    .map((touch) => action.power + touch)
    .filter((power) => power > 0 && power <= 1);
  const touched = go(powers, (power) => judge({ ...best.tried, action: { ...action, power } }));
  // The best for it after the best answer to it.
  const hasSlowEnemy = state.characters.some((c) => c.team !== bot.team && isSlow(c.weaponId));
  const [first = best, ...others] = [best, ...touched]
    .sort((a, b) => b.worth - a.worth)
    .slice(0, hasSlowEnemy ? Math.min(replies, 2) : replies);
  const answered = go([first, ...others], (one) => {
    const reply = one.after ? playReply(one.after.state, one.after.terrain, bot.team, skill) : 0;
    return { ...one, worth: one.worth + one.threat - Math.max(one.threat, reply) };
  });
  const { tried, worth } = pick(answered) ?? first;
  return { ...tried, worth };
};

/**
 * Where else to fire from: a step aside on a peg or an edge, or a slope nearby, that makes it lean
 * otherwise by so many degrees. The shot from there has to be worth this much more health. It looks
 * for places until this share of its time is gone.
 */
const LEAN = { steps: [1, 2, 3], tilt: 10, worth: 50, places: 2, time: 0.8 };
/** How many shots it plays out at each of these places. */
const LEAN_REHEARSALS = 4;
/** The elevation from which a shot comes down on whoever it dropped before. */
const STEEP = 85;

/**
 * A walk to where it leans otherwise, and a shot from there that does more than any from here. The
 * user's idea. With several volleys a steep one may: whoever loses the ground to the first falls to the
 * next below, and only a steep shot is still right for those after it. On a steep slope a spread often
 * cannot land together, but may from flatter ground nearby.
 */
const leanFor = (
  state: TMatchState,
  terrain: TTerrain,
  bot: TCharacter,
  { tries, effort, weapon }: { tries: readonly TTry[]; effort: number; weapon: TWeapon },
  trait: TBotTrait | undefined,
  skill: TSkill,
): TMatchAction[] | undefined => {
  const shot = planShot(bot, weapon);
  const isSpread = shot.missiles.some(({ offset }) => offset !== 0);
  // A steep shot makes small mistakes large.
  const isSteep = !isSpread && skill.angleError === 0 && shot.starts.length > 1;
  // On flat ground a spread does best already, and looking around would cost it the best shot from here.
  const isLeaning = isSpread && Math.abs(bot.slope) >= STEEP_SLOPE;
  if (skill.rehearsals === 0 || (!isLeaning && !isSteep)) return undefined;
  const footing = getFooting(state, terrain, bot, skill);
  const glance = { ...skill, ...GLANCE };
  const places = [...LEAN.steps, ...(isSpread ? skill.walks : [])]
    .filter((distance) => distance <= bot.stamina)
    .flatMap((distance) =>
      ([1, -1] as const).flatMap((direction) => {
        if (skill.getTimeSpent() >= LEAN.time) return [];
        const walk: TMatchAction = { type: 'move', direction, distance };
        const tried = applyAction(state, terrain, walk);
        const there = tried.ok ? tried.state.characters.find(({ id }) => id === bot.id) : undefined;
        if (!tried.ok || !there || !isAlive(there) || there.y - bot.y > HOLE_DEPTH) return [];
        if (tried.events.some(({ type }) => type === 'fall')) return [];
        if (Math.abs(there.slope - bot.slope) < LEAN.tilt) return [];
        if (getFooting(tried.state, terrain, there, skill) < footing) return [];
        const after = tried.state;
        const [, highest] = getElevations(weapon, Math.abs(there.slope), 1, bot.abilities);
        const off = isSteep
          ? Math.abs(highest - STEEP)
          : (aim(after, terrain, there, glance, trait, { care: 'rough', way: 'straight' })?.rank ??
            Infinity);
        return [{ walk, there, after, off }];
      }),
    )
    // The nearest of those that are as good.
    .sort((one, other) => one.off - other.off)
    .slice(0, LEAN.places);
  if (places.length === 0) return undefined;
  const light: TSkill = {
    ...skill,
    rehearsals: LEAN_REHEARSALS,
    // No more than these, and no small changes to them.
    rehearsedMissiles: effort * LEAN_REHEARSALS,
    replies: 0,
  };
  const here = rehearse(state, terrain, bot, { tries, effort }, trait, light);
  // Out of time: nothing to compare with.
  if (!here) return undefined;
  let worth = here.worth + LEAN.worth;
  let plan: TMatchAction[] | undefined;
  for (const { walk, there, after } of places) {
    const found = aim(after, terrain, there, light, trait, { way: 'straight', isSteep });
    if (!found || found.miss > skill.near) continue;
    const best = rehearse(after, terrain, there, found, trait, light);
    if (!best || best.worth <= worth) continue;
    worth = best.worth;
    plan = [walk, best.action];
  }
  return plan;
};

/** Ground this near, to each side, is what keeps someone in a hole from firing out of it. */
const PIT_REACH = 400;
/** Pixels of ground to dig through are worth this much of its own health. */
const PIT_WORTH = 1.5;
/** A little ground over its head is no pit. */
const PIT_LEFT = 12;
/** Neither is a wall lower than this, or farther away. */
const PIT_WALL = { height: 45, reach: 90 };
/** How hard anyone thinks about a way out. */
const PIT_EFFORT = { angles: 8, rehearsals: 5 };
/** Pixels to walk for a place where it leans less, and can fire higher. */
const PIT_STEPS = [12, 25, 40];

/** Whether there is a wall right next to someone, on the side of an enemy. */
const isInPit = (state: TMatchState, terrain: TTerrain, bot: TCharacter): boolean =>
  state.characters.some((enemy) => {
    if (!isAlive(enemy) || enemy.team === bot.team) return false;
    const side = enemy.x < bot.x ? -1 : 1;
    return Array.from({ length: PIT_WALL.reach / 10 }, (_, step) => (step + 1) * 10 * side).some(
      (aside) => isGround(terrain, bot.x + aside, bot.y - PIT_WALL.height),
    );
  });

/**
 * For whoever sits so deep that no shot gets out: one that opens the way of a shot that would hit
 * someone, without the ground around it. Each is played out, and hurts it as little as it can.
 */
const digOut = (
  state: TMatchState,
  terrain: TTerrain,
  bot: TCharacter,
  skill: TSkill,
  trait: TBotTrait | undefined,
): TShotAction | undefined => {
  const { width, height, cells } = terrain;
  const open: TTerrain = { width, height, cells: cells.slice() };
  const [from, to] = [Math.max(0, bot.x - PIT_REACH), Math.min(width, bot.x + PIT_REACH)];
  // What never breaks stays in the way.
  for (let row = 0; row < bot.y; row++) {
    for (let index = row * width + from; index < row * width + to; index++) {
      if (cells[index] === TERRAIN.DESTRUCTIBLE) open.cells[index] = TERRAIN.AIR;
    }
  }
  const wanted = aim(state, open, bot, { ...skill, ...PIT_EFFORT }, trait, {
    willUseSpecial: false,
  });
  if (!wanted || wanted.miss > HARMLESS) return undefined;
  const judge = ({ action, miss }: TTry) => {
    const planned = applyAction(state, { ...open, cells: open.cells.slice() }, action);
    const dug: TTerrain = { ...terrain, cells: cells.slice() };
    const fired = applyAction(state, dug, action);
    if (!planned.ok || !fired.ok) return undefined;
    const missile = planned.events.find((event) => event.type === 'missile');
    const after = fired.state.characters.find(({ id }) => id === bot.id);
    if (!missile || !after || after.health <= 0) return undefined;
    const countOnWay = (ground: TTerrain, down: number) =>
      missile.path.slice(1).reduce((sum, { x, y }, index) => {
        if (Math.abs(x - bot.x) > PIT_REACH || y >= bot.y) return sum;
        const before = missile.path[index] ?? { x, y };
        const [column, row] = [Math.floor(x), Math.floor(y + down)];
        const isIn = column >= 0 && column < width && row >= 0 && row < height;
        const isBlocked = isIn && ground.cells[row * width + column] !== TERRAIN.AIR;
        return sum + (isBlocked ? Math.hypot(x - before.x, y - before.y) : 0);
      }, 0);
    if (countOnWay(terrain, 0) < PIT_LEFT) return undefined;
    const left = countOnWay(dug, after.y - bot.y);
    return { action, cost: left * PIT_WORTH + (bot.health - after.health) + Math.max(0, miss) / 5 };
  };
  const [best] = [wanted, ...wanted.tries]
    .flatMap((tried) => judge(tried) ?? [])
    .sort((a, b) => a.cost - b.cost);
  return best?.action;
};

/** Digs from here, or walks to where it can. */
const leavePit = (...[state, terrain, bot, skill, trait]: Parameters<typeof digOut>) => {
  const dig = digOut(state, terrain, bot, skill, trait);
  if (dig) return dig;
  const footing = skill.digWorth > 0 ? getFooting(state, terrain, bot, skill) : 0;
  for (const distance of PIT_STEPS.filter((step) => step <= bot.stamina)) {
    for (const direction of [1, -1] as const) {
      if (skill.getTimeSpent() >= 1) return undefined;
      const walk: TMatchAction = { type: 'move', direction, distance };
      const tried = applyAction(state, terrain, walk);
      const there = tried.ok ? tried.state.characters.find(({ id }) => id === bot.id) : undefined;
      if (!tried.ok || !there || !isAlive(there) || there.x === bot.x) continue;
      if (footing > 0 && getFooting(tried.state, terrain, there, skill) < footing) continue;
      if (digOut(tried.state, terrain, there, skill, trait)) return walk;
    }
  }
  return undefined;
};

/** What a bot does next, or all of it to the end of its turn. */
const decide = (
  state: TMatchState,
  terrain: TTerrain,
  level: TBotLevel = 'normal',
  random: () => number = Math.random,
  trait?: TBotTrait,
  /** From `rememberShot`. */
  lastShot?: TBotShot,
  /** The share of its time to think that is gone. Without it, it takes as long as it needs. */
  getTimeSpent: () => number = () => 0,
): TMatchAction | TMatchAction[] => {
  const bot = state.characters.find(({ id }) => id === state.activeId);
  if (!bot) return { type: 'pass' };
  const skill: TSkill = { ...SKILLS[level], getTimeSpent };
  const last = skill.isLearning ? lastShot : undefined;

  const isCharged = bot.charge >= MAX_CHARGE;
  const hasMore = isCharged || bot.items.some(Boolean);
  // With little time a glance has to do for what comes before the shot, which needs the most of it.
  const isGlance = hasMore && getTimeSpent() > 0;
  let best = aim(state, terrain, bot, skill, trait, { last, care: isGlance ? 'rough' : 'plain' });
  const isHurried = () => getTimeSpent() >= HURRY;
  // A closer look rarely helps a shot this far off, and leaves no time to look for a better place.
  if (level !== 'easy' && best && best.miss > HARMLESS && !isInPit(state, terrain, bot)) {
    const walk = findWalk(state, terrain, bot, skill, trait, best.miss);
    if (walk) return walk;
  }
  if (level !== 'easy' && (!best || (best.miss > skill.near && !isHurried()))) {
    best = aim(state, terrain, bot, skill, trait, { care: 'fine', last });
  }
  const isSure = best !== undefined && best.miss <= skill.near;
  // Whoever can kill with what it has keeps the rest.
  let isEnough = false;
  let keepsSpecial = false;
  if (level !== 'easy' && best && isSure && hasMore && !isHurried()) {
    const plain = isCharged
      ? aim(state, terrain, bot, skill, trait, {
          willUseSpecial: false,
          last,
          care: isGlance ? 'rough' : 'plain',
        })
      : best;
    keepsSpecial =
      isCharged &&
      plain !== undefined &&
      plain.miss <= skill.near &&
      isDeadly(state, terrain, bot, plain, false);
    if (keepsSpecial) best = plain;
    isEnough =
      keepsSpecial || (best !== undefined && isDeadly(state, terrain, bot, best, isCharged));
  }
  // Before anything is used up: the plan may change with the place.
  if (skill.digWorth > 0 && !isEnough) {
    const firm = findFirmGround(state, terrain, bot, skill, trait, best?.miss ?? Infinity);
    if (firm) return firm;
  }
  const habit = { chance: skill.itemChance, count: skill.items };
  const slot = isEnough
    ? undefined
    : chooseItemSlot(state, bot, level, trait, habit, isSure, random);
  if (slot !== undefined) return { type: 'use', slot };
  const junk = level === 'hard' || level === 'nightmare' ? findJunk(state, bot) : undefined;
  if (junk !== undefined) return { type: 'drop', slot: junk };

  if ((!best || best.miss > HARMLESS) && isInPit(state, terrain, bot)) {
    const out =
      findWalk(state, terrain, bot, skill, trait, best?.miss ?? Infinity, HARMLESS) ??
      leavePit(state, terrain, bot, skill, trait);
    if (out) return out;
  }
  if (!isSure) {
    const walk = findWalk(state, terrain, bot, skill, trait, best?.miss ?? Infinity);
    if (walk) return walk;
  }
  // Not wasted on a miss, but for beginners.
  const isWorthIt = level === 'easy' || (best !== undefined && best.miss <= HARMLESS);
  if (isCharged && !keepsSpecial) {
    if (best && isWorthIt) return { type: 'special' };
    best = aim(state, terrain, bot, skill, trait, { care: 'fine', willUseSpecial: false, last });
  }
  if (!best) return { type: 'pass' };
  let isOpening = false;
  if (best.miss > HARMLESS) {
    const helper = level === 'easy' ? undefined : findHelper(state, terrain, bot, skill, trait);
    if (helper !== undefined) return { type: 'use', slot: helper };
    const through = aim(state, terrain, bot, skill, trait, {
      willUseSpecial: false,
      last,
      digs: DIG_THROUGH.shots,
    });
    if (through && through.miss <= HARMLESS + DIG_THROUGH.shots * DIG_THROUGH.cost) {
      best = through;
      isOpening = true;
    } else if (level !== 'easy' && best.forBoxes) best = { ...best, ...best.forBoxes, tries: [] };
  }

  if (skill.replies > 0 && !isEnough && !isHurried()) {
    const space = findSpace(state, terrain, bot, skill, trait, best.miss);
    if (space) return space;
  }
  if (isGlance && !isOpening && best.tries.length === 0 && !best.forBoxes) {
    const better = aim(state, terrain, bot, skill, trait, { willUseSpecial: !isCharged, last });
    if (better && better.miss <= Math.max(best.miss, skill.near)) best = better;
  }
  if (!isOpening && best.miss <= skill.near) {
    const plan = leanFor(state, terrain, bot, best, trait, skill);
    // Whoever makes mistakes thinks again from there, and makes them then.
    if (plan) return skill.angleError > 0 ? plan.slice(0, 1) : plan;
  }
  // What it does now says nothing about the way it opens.
  const perfect = isOpening ? undefined : rehearse(state, terrain, bot, best, trait, skill);
  if (perfect) best = { ...best, ...perfect };

  const { action, elevation } = best;
  const { facing, power } = action;
  const range = getElevations(best.weapon, bot.slope, facing, bot.abilities);
  const error = getError(last, { x: bot.x, wind: state.wind, facing, elevation, power });
  const off = () => random() * 2 - 1;
  const aimed = Math.min(
    range[1],
    Math.max(range[0], elevation + off() * skill.angleError * error),
  );
  return {
    ...action,
    angle: toAngle(aimed, action.facing),
    power: Math.min(1, action.power * (1 + off() * skill.powerError * error)),
  };
};

/**
 * What a bot whose turn it is does next. Changes nothing. Ask again with the new state after
 * each action that does not end the turn. `random` gives 0 to 1, as `Math.random` does.
 */
export const chooseBotAction = (...args: Parameters<typeof decide>): TMatchAction =>
  [decide(...args)].flat()[0] ?? { type: 'pass' };

/** The slot of an item that makes a hit of a shot that has none: more shots that dig on, or one that homes in. */
const findHelper = (
  state: TMatchState,
  terrain: TTerrain,
  bot: TCharacter,
  skill: TSkill,
  trait: TBotTrait | undefined,
): number | undefined => {
  if (bot.usedItems.length >= skill.items) return undefined;
  const slot = bot.items.findIndex((item) => {
    if (!item || skill.getTimeSpent() >= 1) return false;
    if (getVolleyCount(item) === 1 && !getItem(item)?.isHoming && !hasNuke([item])) return false;
    const helped = { ...bot, usedItems: [...bot.usedItems, item] };
    const shot = aim(state, terrain, helped, skill, trait, { willUseSpecial: false });
    return shot !== undefined && shot.miss <= skill.near;
  });
  return slot < 0 ? undefined : slot;
};

/** More than any turn needs: a bot that never makes up its mind passes. */
const MOST_ACTIONS = 20;

/** All that a bot does in its turn, thought through before the first of it. The last one ends the turn. */
export const chooseBotTurn = (
  state: TMatchState,
  terrain: TTerrain,
  ...rest: Parameters<typeof chooseBotAction> extends [unknown, unknown, ...infer TRest]
    ? TRest
    : never
): TMatchAction[] => {
  const actions: TMatchAction[] = [];
  let current = state;
  while (actions.length < MOST_ACTIONS) {
    const next = [decide(current, terrain, ...rest)].flat();
    actions.push(...next);
    const action = next.at(-1);
    if (!action || action.type === 'shoot' || action.type === 'pass') return actions;
    const result = applyAction(current, terrain, action);
    if (!result.ok || result.state.winner || result.state.turn !== state.turn) return actions;
    current = result.state;
  }
  return [...actions, { type: 'pass' }];
};

/** Whether a shot, with the special one used before it or not, already kills an enemy. */
const isDeadly = (
  state: TMatchState,
  terrain: TTerrain,
  bot: TCharacter,
  { action, missiles }: { action: TShotAction; missiles: number },
  usesSpecial: boolean,
): boolean => {
  // Playing so many out takes too long, and they are more than enough.
  if (missiles > OVERKILL) return true;
  const before = usesSpecial ? applyAction(state, terrain, { type: 'special' }) : undefined;
  const from = before?.ok ? before.state : state;
  const copy = { ...terrain, cells: terrain.cells.slice() };
  const result = applyAction(from, copy, action);
  if (!result.ok) return false;
  return result.state.characters.some(
    ({ id, health, team }) =>
      team !== bot.team &&
      health === 0 &&
      state.characters.some((c) => c.id === id && c.health > 0),
  );
};

/** An item worth less than what a box may bring, to throw away while there are boxes to catch. */
const findJunk = (state: TMatchState, bot: TCharacter): number | undefined => {
  const { items } = bot;
  if (state.boxes.length === 0 || countItems(bot) < ITEM_SLOTS) return undefined;
  if (isMateInNeed(state, bot)) return undefined;
  const [weakest] = items
    .flatMap((item, slot) => (item ? [{ slot, strength: getItemStrength(item, false) }] : []))
    .sort((a, b) => a.strength - b.strength);
  return weakest && weakest.strength <= JUNK_STRENGTH ? weakest.slot : undefined;
};

/** What a bot keeps in mind of a shot, to be asked for `state` as it was before. */
export const rememberShot = (
  state: TMatchState,
  { facing, angle, power }: TShotAction,
  last?: TBotShot,
): TBotShot => {
  const x = state.characters.find(({ id }) => id === state.activeId)?.x ?? 0;
  const shot = { x, wind: state.wind, facing, elevation: toElevation(angle, facing), power };
  return { ...shot, error: getError(last, shot) };
};
