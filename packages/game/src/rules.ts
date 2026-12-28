import { raiseGhosts } from './ghosts';
import { MAX_CHARGE, planShot, SPECIAL_ITEM } from './items';
import type {
  TActionResult,
  TCharacter,
  TMatchAction,
  TMatchEvent,
  TMatchState,
  TTerrain,
} from './match';
import { advanceMission, moveMonsters } from './mission-play';
import { leanOnGround, walk } from './movement';
import { shoot } from './shot';
import { copyState } from './state';
import { finishMatch, startNextTurn } from './turn';
import { getElevations, WEAPONS } from './weapons';

/** So that the client's own sums may differ in the last digit. */
const ROUNDING = 0.001;

const reject = (reason: string): TActionResult => ({ ok: false, reason });

const isWithin = (value: number, min: number, max: number): boolean =>
  Number.isFinite(value) && value >= min && value <= max;

const endOf = (events: TMatchEvent[]): number =>
  Math.max(0, ...events.map((event) => event.at + ('duration' in event ? event.duration : 0)));

const settle = (
  before: TMatchState,
  state: TMatchState,
  terrain: TTerrain,
  events: TMatchEvent[],
  isTurnOver: boolean,
): TActionResult => {
  // Only a shot counts as a turn of a mission, and only after one the scarecrows have theirs.
  const hasShot = events.some(({ type }) => type === 'shoot');
  if (hasShot) moveMonsters(state, terrain, endOf(events), events);
  leanOnGround(state, terrain);
  raiseGhosts(before, state);
  const end = endOf(events);
  const isFinished = state.mission
    ? advanceMission(state, terrain, end, events, hasShot)
    : finishMatch(state, end, events);
  if (!isFinished && isTurnOver) startNextTurn(state, end, events);
  return { ok: true, state, events: events.sort((a, b) => a.at - b.at) };
};

const findActive = (state: TMatchState): TCharacter | undefined =>
  state.characters.find(({ id, health }) => id === state.activeId && health > 0);

/**
 * Plays an action of the active character. `state` is never changed: the new one is in the
 * result. `terrain` is changed in place when the action succeeds, and already has every crater
 * in the result, so the caller must not apply them again. A rejected action changes nothing.
 */
export const applyAction = (
  state: TMatchState,
  terrain: TTerrain,
  action: TMatchAction,
): TActionResult => {
  if (state.winner) return reject('The match is over');
  const next = copyState(state);
  const active = findActive(next);
  if (!active) return reject('No character has the turn');
  const events: TMatchEvent[] = [];

  switch (action.type) {
    case 'move': {
      if (![-1, 1].includes(action.direction)) return reject('Invalid direction');
      if (!Number.isFinite(action.distance) || action.distance < 0) {
        return reject('Invalid distance');
      }
      if (action.distance > 0 && active.stamina <= 0) return reject('No stamina left');
      walk(terrain, active, action.direction, action.distance, events);
      if (active.health === 0) active.isSuicide = true;
      return settle(state, next, terrain, events, active.health === 0);
    }
    case 'shoot': {
      const weapon = WEAPONS.find(({ id }) => id === active.weaponId);
      if (!weapon) return reject('Unknown weapon');
      const { angle, facing } = action;
      if (![-1, 1].includes(facing)) return reject('Invalid direction');
      const elevation = facing === 1 ? angle : 180 - angle;
      const [lowest, highest] = getElevations(weapon, active.slope, facing, active.abilities);
      if (!isWithin(elevation, lowest - ROUNDING, highest + ROUNDING)) {
        return reject('Invalid angle');
      }
      active.facing = facing;
      if (!isWithin(action.power, 0, 1)) return reject('Invalid power');
      const shot = planShot(active, weapon);
      shoot(next, terrain, active, weapon, shot, action, events);
      return settle(state, next, terrain, events, true);
    }
    case 'use': {
      const itemId = active.items[action.slot];
      if (!itemId) return reject('No such item');
      active.items[action.slot] = null;
      active.usedItems.push(itemId);
      events.push({ type: 'use', at: 0, id: active.id, itemId });
      return settle(state, next, terrain, events, false);
    }
    case 'special':
      if (active.charge < MAX_CHARGE) return reject('Not charged yet');
      active.charge = 0;
      active.usedItems.push(SPECIAL_ITEM);
      events.push({ type: 'use', at: 0, id: active.id, itemId: SPECIAL_ITEM });
      return settle(state, next, terrain, events, false);
    case 'drop':
      if (!active.items[action.slot]) return reject('No such item');
      active.items[action.slot] = null;
      return settle(state, next, terrain, events, false);
    case 'pass':
      return settle(state, next, terrain, events, true);
    case 'haunt':
    default:
      return reject('Unknown action');
  }
};

/** Takes out someone who gave up or disconnected. Never changes `terrain`. */
export const removePlayer = (state: TMatchState, terrain: TTerrain, id: string): TActionResult => {
  if (state.winner) return reject('The match is over');
  const next = copyState(state);
  const character = next.characters.find((c) => c.id === id);
  if (!character || character.ghost === null) return reject('Not in the match');
  // Its ghost leaves with it.
  character.ghost = null;
  if (character.health === 0) return { ok: true, state: next, events: [] };
  character.health = 0;
  return settle(state, next, terrain, [{ type: 'death', at: 0, id }], id === state.activeId);
};
