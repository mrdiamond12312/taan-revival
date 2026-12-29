import { estimateDamage, getAbility } from './ability-rules';
import { ABILITY } from './equipment';
import { catchBox, CATCH_RADIUS, getItemStrength, hasSpecial, planShot } from './items';
import type {
  TActionResult,
  TCharacter,
  TMatchAction,
  TMatchEvent,
  TMatchState,
  TTerrain,
} from './match';
import { copyState } from './state';
import { WEAPONS } from './weapons';

/**
 * Pixels a rested ghost can fly, and the share of them it gets back every turn. The original has
 * such a limit, as sets of clothes add to it, but no table has its size: that is an estimate.
 */
const GHOST_ENERGY = 450;
export const getGhostEnergy = (character: TCharacter): number =>
  GHOST_ENERGY + getAbility(character, ABILITY.ghostMove);
const GHOST_REST = 0.5;
/** Pixels per second. An estimate. */
const GHOST_SPEED = 500;
/** How far above the feet of the dead its middle is. */
const GHOST_HEIGHT = 40;

type TPoint = { x: number; y: number };
type TGhost = NonNullable<TCharacter['ghost']>;

const reject = (reason: string): TActionResult => ({ ok: false, reason });

/** Whoever died becomes a ghost where it last stood, and not where it fell to. */
export const raiseGhosts = (before: TMatchState, state: TMatchState): void => {
  for (const character of state.characters) {
    if (character.health > 0 || character.monsterId || character.ghost !== undefined) continue;
    const { x, y } = before.characters.find(({ id }) => id === character.id) ?? character;
    character.ghost = { x, y: Math.max(0, y - GHOST_HEIGHT), energy: getGhostEnergy(character) };
  }
};

/** How far along the way from one point to another, from 0 to 1, it is nearest to a third. */
const findNearest = (from: TPoint, to: TPoint, point: TPoint): number => {
  const [x, y] = [to.x - from.x, to.y - from.y];
  const length = x ** 2 + y ** 2;
  if (length === 0) return 0;
  return Math.min(1, Math.max(0, ((point.x - from.x) * x + (point.y - from.y) * y) / length));
};

/** How far a ghost gets in one turn on its way to somewhere. */
const planFlight = ({ x, y, energy }: TGhost, target: TPoint) => {
  const from = { x, y };
  const distance = Math.hypot(target.x - x, target.y - y);
  const share = Math.min(1, energy / Math.max(1, distance));
  const to = {
    x: Math.round(x + (target.x - x) * share),
    y: Math.round(y + (target.y - y) * share),
  };
  return { from, to, distance, share };
};
const getCatchRadius = (character: TCharacter): number =>
  CATCH_RADIUS * (1 + getAbility(character, ABILITY.ghostCatchRadius) / 100);
const isOnWay = (from: TPoint, to: TPoint, point: TPoint, radius: number): boolean => {
  const progress = findNearest(from, to, point);
  const x = from.x + (to.x - from.x) * progress;
  const y = from.y + (to.y - from.y) * progress;
  return Math.hypot(point.x - x, point.y - y) <= radius;
};

/** Every ghost flies on to where it was sent, and catches the boxes on its way. */
export const moveGhosts = (state: TMatchState, at: number, events: TMatchEvent[]): void => {
  for (const character of state.characters) {
    const { ghost } = character;
    if (!ghost) continue;
    const rested = getGhostEnergy(character);
    const radius = getCatchRadius(character);
    const { target = { x: ghost.x, y: ghost.y }, energy } = ghost;
    const { from, to, distance, share } = planFlight(ghost, target);
    const duration = Math.round(((distance * share) / GHOST_SPEED) * 1000);
    if (duration > 0) {
      events.push({ type: 'haunt', at, id: character.id, path: [from, to], duration });
    }
    character.ghost = {
      ...to,
      energy: Math.min(rested, Math.round(energy - distance * share + rested * GHOST_REST)),
      ...(energy < distance && { target }),
    };

    const caught = state.boxes
      .map((box) => ({ box, progress: findNearest(from, to, box) }))
      .filter(({ box }) => isOnWay(from, to, box, radius))
      .sort((a, b) => a.progress - b.progress);
    for (const { box, progress } of caught) {
      catchBox(state, character, box.id, at + Math.round(duration * progress), events);
    }
  }
};

/** Whether someone may use its items for whoever has the turn: ghosts for teammates, all for a captain. */
export const canGiveItems = (giver?: TCharacter, active?: TCharacter): boolean =>
  giver !== undefined &&
  active !== undefined &&
  giver.id !== active.id &&
  giver.team === active.team &&
  (Boolean(giver.ghost) || (giver.health > 0 && active.isCaptain === true));

/**
 * Plays an action of someone who does not have the turn: a ghost may be sent somewhere, items
 * thrown away, or used for a teammate; see `canGiveItems`. Like `applyAction`, it never changes
 * `state`.
 */
export const applyGhostAction = (
  state: TMatchState,
  { width, height }: Pick<TTerrain, 'width' | 'height'>,
  id: string,
  action: TMatchAction,
): TActionResult => {
  if (state.winner) return reject('The match is over');
  const next = copyState(state);
  const character = next.characters.find((c) => c.id === id);
  if (!character || character.ghost === null) return reject('Not in the match');
  const { ghost, items } = character;

  switch (action.type) {
    case 'haunt': {
      if (!ghost) return reject('It is not your turn');
      const { x, y } = action;
      if (!(x >= 0 && x <= width && y >= 0 && y <= height)) return reject('Invalid place');
      ghost.target = { x: Math.round(x), y: Math.round(y) };
      return { ok: true, state: next, events: [] };
    }
    case 'use': {
      const itemId = items[action.slot];
      if (!itemId) return reject('No such item');
      const active = next.characters.find((c) => c.id === next.activeId);
      if (!active || !canGiveItems(character, active)) return reject('It is not your turn');
      items[action.slot] = null;
      active.usedItems.push(itemId);
      return { ok: true, state: next, events: [{ type: 'use', at: 0, id: active.id, itemId }] };
    }
    case 'drop':
      if (!items[action.slot]) return reject('No such item');
      items[action.slot] = null;
      return { ok: true, state: next, events: [] };
    case 'move':
    case 'shoot':
    case 'special':
    case 'pass':
      return reject('It is not your turn');
  }
};

/** A shot rarely does all of its damage. A guess. */
const LIKELY_SHARE = 0.7;
/** Whether an enemy has so little health left that whoever has the turn needs no help to kill it. */
const canKill = (state: TMatchState, active: TCharacter): boolean => {
  const weapon = WEAPONS.find(({ id }) => id === active.weaponId);
  if (!weapon) return false;
  const shot = planShot(active, weapon);
  const damage = shot.volleyDamage * shot.damageShare * shot.starts.length * LIKELY_SHARE;
  return state.characters.some(
    (enemy) =>
      enemy.team !== active.team &&
      enemy.health > 0 &&
      estimateDamage(damage, { state, shooter: active, target: enemy, shot }) >= enemy.health,
  );
};

/** What a whole flight has to be worth, in boxes: a ghost needs its rest. A guess. */
const FLIGHT_COST = 0.05;
const PATH_STEP = 4;
/** More than any chance is worth, and less than a box that is there. */
const SURE_WORTH = 0.5;

/**
 * Where a ghost goes: where it catches the most, now or once the next shot has left a box somewhere
 * on `shotPath`, but not where another ghost is going. With nothing in reach, to the nearest box.
 */
const chooseTarget = (
  state: TMatchState,
  character: TCharacter,
  ghost: TGhost,
  shotPath: readonly TPoint[],
): TPoint | undefined => {
  const others = state.characters.flatMap((other) => {
    if (other.id === character.id || !other.ghost?.target) return [];
    const { target } = other.ghost;
    return [{ ...planFlight(other.ghost, target), target, radius: getCatchRadius(other) }];
  });
  const isFree = (point: TPoint) =>
    point.y >= 0 &&
    !others.some(
      ({ from, to, target, radius }) =>
        isOnWay(from, to, point, radius) || isOnWay(target, target, point, radius),
    );
  const boxes = state.boxes.filter(isFree);
  const path = shotPath.filter(isFree);
  const radius = getCatchRadius(character);
  // The points next to each other are about as good, and this runs between the messages of every room.
  const [best] = [...boxes, ...path.filter((_, index) => index % PATH_STEP === 0)]
    .map((target) => {
      const { from, to, distance, share } = planFlight(ghost, target);
      const count = (points: readonly TPoint[]) =>
        points.filter((point) => isOnWay(from, to, point, radius)).length;
      const caught = count(boxes) + count(path) / Math.max(1, shotPath.length);
      const cost = ((distance * share) / getGhostEnergy(character)) * FLIGHT_COST;
      return { target, worth: caught - cost };
    })
    .sort((a, b) => b.worth - a.worth);
  const distanceTo = ({ x, y }: TPoint) => Math.hypot(x - ghost.x, y - ghost.y);
  const [nearest] = boxes.sort((a, b) => distanceTo(a) - distanceTo(b));
  // One it can catch next turn is better than a chance now, which would leave it without the strength.
  const nextReach = ghost.energy + getGhostEnergy(character) * GHOST_REST;
  const isNext = nearest !== undefined && distanceTo(nearest) <= nextReach;
  return best && best.worth > (isNext ? SURE_WORTH : 0) ? best.target : nearest;
};

/**
 * What a bot without the turn does as one begins: it helps a teammate, and sends its ghost for a box.
 * `shotPath` is the way that the next shot will probably take.
 */
export const chooseGhostActions = (
  state: TMatchState,
  id: string,
  shotPath: readonly TPoint[] = [],
): TMatchAction[] => {
  const character = state.characters.find((c) => c.id === id);
  if (!character) return [];
  const { ghost, items } = character;
  const actions: TMatchAction[] = [];

  const active = state.characters.find((c) => c.id === state.activeId);
  const isSpecial = active !== undefined && hasSpecial(active);
  const [best] = items
    .flatMap((itemId, slot) =>
      itemId ? { slot, strength: getItemStrength(itemId, isSpecial) } : [],
    )
    .filter(({ strength }) => strength > 1)
    .sort((a, b) => b.strength - a.strength);
  if (best && active && canGiveItems(character, active) && !canKill(state, active))
    actions.push({ type: 'use', slot: best.slot });

  if (!ghost) return actions;
  const target = chooseTarget(state, character, ghost, shotPath);
  if (target) actions.push({ type: 'haunt', x: target.x, y: target.y });
  return actions;
};
