import { ABILITY, sumAbility } from './equipment';
import {
  hasItems,
  type TCharacter,
  type TCrater,
  type TMatchEvent,
  type TMatchState,
  type TTerrain,
} from './match';
import { drawRandom } from './random';
import { getAttackShare } from './statuses';
import {
  getElevations,
  getMuzzle,
  getPowerId,
  NUKES,
  type TLaunch,
  type TWeapon,
  WEAPONS,
} from './weapons';

export const MAX_CHARGE = 100;

/** How many items a character can hold, and the most with a necklace. */
export const ITEM_SLOTS = 3;
export const MAX_ITEM_SLOTS = 4;
export const getItemSlots = ({ abilities = [] }: TCharacter): number =>
  sumAbility(abilities, ABILITY.necklace) > 0 ? MAX_ITEM_SLOTS : ITEM_SLOTS;

type TItem = {
  name: string;
  /**
   * Fires everything this many times, one after the other, those of `extraVolleys` too: +1, +2 and
   * x3 make 12. The user's rule, as no table has one.
   */
  volleys?: number;
  /** Fires everything this many more times, which adds up: +1 and +2 make 4 together. */
  extraVolleys?: number;
  /** Fires everything this many times at once, fanned out. */
  fan?: number;
  damage?: number;
  /** Fires the stronger missiles of the weapon, or of the nuke. A special shot keeps its own. */
  isPower?: boolean;
  /** Fires a nuke instead of what the weapon does. A special shot keeps its own, and hurts more. */
  isNuke?: boolean;
  /** Turns to the nearest enemy at the top of its way. */
  isHoming?: boolean;
};

/*
 * The original's items by the name of their art, which shows what they do.
 */
const ITEMS: Partial<Record<string, TItem>> = {
  double: { name: 'Double shot', volleys: 2 },
  triple: { name: 'Triple shot', volleys: 3 },
  triple_spread: { name: 'Triple spread', fan: 3 },
  plus1: { name: 'One more volley', extraVolleys: 1 },
  plus2: { name: 'Two more volleys', extraVolleys: 2 },
  power: { name: 'Power', isPower: true },
  nuclear: { name: 'Nuclear', isNuke: true },
  guided: { name: 'Guided', isHoming: true },
  ...Object.fromEntries(
    Array.from({ length: 10 }, (_, index): [string, TItem] => {
      const percent = (index + 1) * 5;
      const id = `damage${String(percent).padStart(2, '0')}`;
      return [id, { name: `Damage +${percent}%`, damage: 1 + percent / 100 }];
    }),
  ),
};
export const getItem = (itemId: string): TItem | undefined => ITEMS[itemId];
export const ITEM_IDS = Object.keys(ITEMS);
/** Those for more damage. */
export const BOOST_IDS = ITEM_IDS.filter((id) => ITEMS[id]?.damage);
export const hasNuke = (itemIds: string[]): boolean => itemIds.some((id) => ITEMS[id]?.isNuke);
/** How many times something is fired with this item. */
export const getVolleyCount = (itemId: string): number =>
  (1 + (ITEMS[itemId]?.extraVolleys ?? 0)) *
  (ITEMS[itemId]?.volleys ?? 1) *
  (ITEMS[itemId]?.fan ?? 1);
/** Whether someone with the turn has a special shot in it, used or about to be. */
export const hasSpecial = ({ charge, usedItems }: TCharacter): boolean =>
  charge >= MAX_CHARGE || usedItems.includes(SPECIAL_ITEM);
/** About how many plain shots one with this item is worth, or special ones: 1 adds nothing. */
export const getItemStrength = (itemId: string, isSpecial: boolean): number => {
  const item = ITEMS[itemId];
  // A nuke does 400 of damage where weapons do about 190; POWER adds about a tenth.
  const nuke = isSpecial ? NUKED_SPECIAL_DAMAGE : 2;
  const ammo = item?.isNuke ? nuke : item?.isHoming || (item?.isPower && !isSpecial) ? 1.1 : 1;
  return getVolleyCount(itemId) * (item?.damage ?? 1) * ammo;
};
/**
 * The special shot, used like an item but paid with a full charge: the original's table of items
 * has it too. Not in `ITEMS`, as no box holds it.
 */
export const SPECIAL_ITEM = 'special';
export const getItemName = (itemId: string): string =>
  itemId === SPECIAL_ITEM ? 'Special shot' : (ITEMS[itemId]?.name ?? itemId);

/*
 * How many boxes there are and where the first ones hang are estimates; that each shot leaves one on
 * its way, how near a missile must come and what fills the gauge of a team are the original's.
 */
const FIRST_BOXES = 3;
const MAX_BOXES = 10;
/** How much of a shot has been flown where a box may hang: not right by anyone. */
const BOX_PROGRESS = { min: 0.2, max: 0.8 };
/** Shots nearly level or straight up would put boxes in the ground or far above the screen. */
const BOX_ELEVATION = { min: 25, max: 65 };
const BOX_CHOICES = 16;
/** Boxes for someone close by still hang on a shot this long. */
const MIN_BOX_SHOT = 400;
export const CATCH_RADIUS = 35;

const GAUGE_PER_LEVEL = 100;
const GAUGE_PER_BOX = 50;
/** For a hit in the middle, whatever its damage: less by as much as it is off. */
const GAUGE_PER_HIT = 20;
/**
 * What the team's gauge gives each of its shots, by level, each instead of the one before. It is not
 * used up. Measured in the original.
 */
const GAUGE_ITEMS = [[], ['damage30'], ['plus1'], ['plus2'], ['plus2', 'triple_spread']];
export const MAX_GAUGE = GAUGE_PER_LEVEL * (GAUGE_ITEMS.length - 1);
export const getGaugeItems = (gauge: number): string[] => [
  ...(GAUGE_ITEMS[Math.floor(gauge / GAUGE_PER_LEVEL)] ?? []),
];
/** How much of the way to the next level is done, from 0 to 1. */
export const getGaugeProgress = (gauge: number): number =>
  gauge >= MAX_GAUGE ? 1 : (gauge % GAUGE_PER_LEVEL) / GAUGE_PER_LEVEL;

/** Measured in the original: one's own turn begins, a shot is fired, and what it does to the others. */
export const CHARGE_PER_TURN = 10;
const CHARGE_PER_SHOT = 10;
const MAX_HIT_CHARGE = 10;
/** From a single small hit; those of 460 and more gave the most. */
const DAMAGE_PER_CHARGE = 20;
export const NUKED_SPECIAL_DAMAGE = 1.5;

const addCharge = (character: TCharacter, amount: number): void => {
  character.charge = Math.min(MAX_CHARGE, character.charge + amount);
};
export const chargeForTurn = (character: TCharacter): void => {
  addCharge(character, CHARGE_PER_TURN);
};
/** Special shots count too. */
export const chargeForShot = (shooter: TCharacter, damage: number): void => {
  const forHits = Math.min(MAX_HIT_CHARGE, Math.round(damage / DAMAGE_PER_CHARGE));
  addCharge(shooter, CHARGE_PER_SHOT + forHits);
};

/** Hangs a box where the active character could shoot through it on the way to an enemy. */
const addBox = (state: TMatchState): void => {
  const alive = state.characters.filter(({ health }) => health > 0);
  const shooter = alive.find(({ id }) => id === state.activeId);
  const enemies = alive.filter(({ team }) => team !== shooter?.team);
  const weapon = WEAPONS.find(({ id }) => id === shooter?.weaponId);
  if (!shooter || !weapon || state.boxes.length >= MAX_BOXES) return;

  const choices = Array.from({ length: BOX_CHOICES }, () => {
    const enemy = enemies[Math.floor(drawRandom(state) * enemies.length)] ?? shooter;
    const facing = enemy.x < shooter.x ? -1 : 1;
    const [lowest, highest] = getElevations(weapon, shooter.slope, facing);
    const elevation = Math.min(
      BOX_ELEVATION.max,
      Math.max(BOX_ELEVATION.min, lowest + drawRandom(state) * (highest - lowest)),
    );
    // A shot without wind that comes down at the enemy is this parabola.
    const start = getMuzzle({ ...shooter, facing });
    const distance = Math.max(MIN_BOX_SHOT, Math.abs(enemy.x - start.x));
    const { min, max } = BOX_PROGRESS;
    const progress = min + drawRandom(state) * (max - min);
    const height =
      distance * progress * (1 - progress) * Math.tan((elevation * Math.PI) / 180) +
      (start.y - enemy.y) * progress;
    const x = Math.round(start.x + facing * distance * progress);
    const y = Math.round(start.y - height);
    const distances = [
      ...state.boxes.map((box) => Math.hypot(box.x - x, box.y - y)),
      // Nor right above a player's head. Scarecrows are too many to avoid like that.
      ...alive.map((c) => (c.monsterId ? Math.hypot(c.x - x, c.y - y) : Math.abs(c.x - x))),
    ];
    return { x, y, space: Math.min(...distances) };
  });
  const [best] = choices.sort((a, b) => b.space - a.space);
  if (!best) return;
  const id = Math.max(0, ...state.boxes.map((box) => box.id)) + 1;
  state.boxes.push({ id, x: best.x, y: best.y });
};

export const addFirstBoxes = (state: TMatchState): void => {
  for (let index = 0; index < FIRST_BOXES; index++) addBox(state);
};

/** Leaves a box anywhere on the way of any missile of a shot, however steep, as the original does. */
export const dropBox = (state: TMatchState, { width }: TTerrain, events: TMatchEvent[]): void => {
  if (state.boxes.length >= MAX_BOXES) return;
  // Nobody would see one above the map or past its sides.
  const points = events
    .flatMap((event) => (event.type === 'missile' ? event.path : []))
    .filter(({ x, y }) => y >= 0 && x >= 0 && x < width);
  const point = points[Math.floor(drawRandom(state) * points.length)];
  if (!point) return;
  const id = Math.max(0, ...state.boxes.map((box) => box.id)) + 1;
  state.boxes.push({ id, x: Math.round(point.x), y: Math.round(point.y) });
};

const fillGauge = (state: TMatchState, { team }: TCharacter, amount: number): void => {
  if (hasItems(state.mode)) return;
  state.gauges[team] = Math.min(MAX_GAUGE, state.gauges[team] + amount);
};

/** Gives what is in a box: an item, or without items a part of the team's gauge. */
export const catchBox = (
  state: TMatchState,
  shooter: TCharacter,
  boxId: number,
  at: number,
  events: TMatchEvent[],
): void => {
  if (!state.boxes.some(({ id }) => id === boxId)) return;
  state.boxes = state.boxes.filter(({ id }) => id !== boxId);
  let itemId: string | undefined;
  if (!hasItems(state.mode)) fillGauge(state, shooter, GAUGE_PER_BOX);
  else {
    const slot = Array.from(
      { length: getItemSlots(shooter) },
      (_, index) => shooter.items[index],
    ).findIndex((held) => !held);
    if (slot >= 0) itemId = ITEM_IDS[Math.floor(drawRandom(state) * ITEM_IDS.length)];
    if (itemId) shooter.items[slot] = itemId;
  }
  events.push({ type: 'catch', at, boxId, id: shooter.id, itemId });
};

/** For the first hit of a shot on an enemy; the original gives nothing for its others. */
export const rewardHit = (state: TMatchState, shooter: TCharacter, closeness: number): void => {
  fillGauge(state, shooter, Math.floor(GAUGE_PER_HIT * closeness));
};

export type TShot = {
  isSpecial: boolean;
  /** What flies: the weapon, its `getPowerId`, or one of `NUKES`. */
  ammoId: string;
  isNuke: boolean;
  /** As in a `missile` event. */
  boostId?: string;
  /** What the damage of each missile is multiplied with. */
  damageShare: number;
  /** Of all missiles that a volley without a fan has. */
  volleyDamage: number;
  crater: Omit<TCrater, 'x' | 'y'>;
  isHoming: boolean;
  /** With the `delay` from the start of the action. */
  missiles: TLaunch[];
  /** When the shooter raises the weapon. */
  starts: { at: number; isExtra: boolean }[];
};

/** Between two volleys. Measured in the original. */
const VOLLEY_DELAY = 1000;
/** From raising the weapon to the shot, from the original's table of weapons. */
export const WINDUP = 700;
/**
 * Degrees between the shots of a fan, and the force each lower one has more. They leave together.
 * Measured in the original with the crossbow, and in videos of the gun and the dynamite.
 */
const FAN_ANGLE = 4;
const FAN_POWER = 0.03;
/** While the client shows the emblem of the weapon: as long as the original's animation. */
export const SPECIAL_DELAY = 2500;

/** So many times the area. */
const enlarge = (crater: TShot['crater'], times: number): TShot['crater'] => {
  const scale = Math.sqrt(times);
  return {
    ...crater,
    radiusX: Math.round(crater.radiusX * scale),
    radiusY: Math.round(crater.radiusY * scale),
    lift: Math.round(crater.lift * scale),
    scale,
  };
};

/** What a weapon fires with the used items. */
export const planShot = (shooter: TCharacter, weapon: TWeapon): TShot => {
  const isSpecial = shooter.usedItems.includes(SPECIAL_ITEM);
  const items = shooter.usedItems.flatMap((id) => ITEMS[id] ?? []);
  const multiply = (key: 'fan' | 'damage' | 'volleys') =>
    items.reduce((product, item) => product * (item[key] ?? 1), 1);

  const isNuked = items.some((item) => item.isNuke);
  const isNuke = isNuked && !isSpecial;
  const isPower = !isSpecial && items.some((item) => item.isPower);
  const nuke = NUKES[isPower ? 'nuclear-power' : 'nuclear'];
  const own = isNuke
    ? nuke.volley
    : isSpecial
      ? weapon.specialVolley
      : isPower
        ? weapon.powerVolley
        : weapon.volley;
  const ownId = isNuke ? 'nuclear' : weapon.id;
  const ammoId = isPower ? getPowerId(ownId) : ownId;
  const fan = multiply('fan');
  const volley = Array.from({ length: fan }, (_, index) => index - (fan - 1) / 2)
    .map((step) =>
      own.map((launch) => ({
        ...launch,
        offset: launch.offset + step * FAN_ANGLE,
        extraPower: launch.extraPower - step * FAN_POWER,
      })),
    )
    .flat();
  const volleys =
    items.reduce((sum, item) => sum + (item.extraVolleys ?? 0), 1) *
    multiply('volleys') *
    (shooter.isCaptain ? 2 : 1);
  const raisedAt = isSpecial ? SPECIAL_DELAY : 0;
  const starts = Array.from({ length: volleys }, (_, index) => ({
    at: raisedAt + index * VOLLEY_DELAY,
    isExtra: index > 0,
  }));
  const missiles = starts.flatMap(({ at }) =>
    volley.map((launch) => ({ ...launch, delay: at + WINDUP + launch.delay })),
  );

  const boost = multiply('damage');
  const digsMore = weapon.isDigger === true && !isNuke && boost > 1;
  const crater = isNuke
    ? { ...nuke.crater, art: ammoId }
    : isSpecial
      ? { ...weapon.specialCrater, art: `${weapon.id}-special` }
      : { ...(isPower ? weapon.powerCrater : weapon.crater), art: ammoId };

  const [boostId] = shooter.usedItems
    .filter((id) => ITEMS[id]?.damage)
    .sort((a, b) => (ITEMS[b]?.damage ?? 0) - (ITEMS[a]?.damage ?? 0));

  return {
    isSpecial,
    ammoId,
    isNuke,
    boostId,
    isHoming: (isSpecial && weapon.isSpecialHoming === true) || items.some((item) => item.isHoming),
    damageShare:
      (digsMore ? 1 : boost) *
      getAttackShare(shooter) *
      (isSpecial && isNuked ? NUKED_SPECIAL_DAMAGE : 1),
    volleyDamage: own.reduce((sum, { damage }) => sum + damage, 0),
    starts,
    crater: digsMore ? enlarge(crater, boost) : crater,
    missiles,
  };
};
