import {
  canGiveItems,
  getElevations,
  MAX_CHARGE,
  type TCharacter,
  type TMatchAction,
  type TMatchEvent,
  type TMatchState,
  WEAPONS,
} from '@taan/game';

export type TControl = 'left' | 'right' | 'up' | 'down' | 'fire';

export type TAim = {
  /** As the server takes it: 0 to the right, 90 straight up, 180 to the left. */
  angle: number;
  facing: TCharacter['facing'];
  /** 0 until the shot is being charged. */
  power: number;
  /** The lowest and the highest that the weapon can aim, like `angle`. */
  range: [number, number];
  /** Degrees the ground rises to the right. */
  slope: number;
};

const START_ELEVATION = 45;
/** Degrees per second, measured in the original: a degree every 64 ms, from the first on. */
const AIM_SPEED = 15.6;
/*
 * Fitted to forces the original sent to our own server, to within 0.4 of 100: the force rises
 * steadily to half, then faster and faster, and falls back the same way.
 */
/** Of 1, a second. */
const CHARGE_SPEED = 0.25;
const STEADY_TIME = 2065;
/** Of 1, by the square of the seconds after `STEADY_TIME`. */
const CHARGE_RUSH = 0.158;
/** Milliseconds to full power, and as many back to none, where the turn is lost. */
const CHARGE_TIME = 3200;
/**
 * What a tap does: pixels and degrees. To the other side it only turns the character around. A key
 * that stays down goes on walking after the delay.
 */
const TAP_STEP = 2;
const TAP_ANGLE = 1;
const HOLD_DELAY = 150;
/** Pixels per message: short enough to stop at once after the key is released. */
const WALK_STEP = 6;
/** Milliseconds to ask for the next step before the last one ends. */
const WALK_LOOKAHEAD = 30;

/** Elevation is above the horizon, whichever way the character looks. */
export const toAngle = (elevation: number, facing: TCharacter['facing']) =>
  facing === 1 ? elevation : 180 - elevation;

/** How strong a shot is that was held for so many milliseconds. */
export const getPower = (time: number): number => {
  const risen = Math.max(0, Math.min(time, 2 * CHARGE_TIME - time));
  const rush = Math.max(0, risen - STEADY_TIME) / 1000;
  return Math.min(1, (CHARGE_SPEED * risen) / 1000 + CHARGE_RUSH * rush ** 2);
};

type TControlsOptions = {
  playerId: string;
  act: (action: TMatchAction) => void;
  /** The charging of a shot begins, or ends without one. */
  onCharge: (isCharging: boolean) => void;
};

/**
 * Turns held keys and buttons into aim and actions. While it is someone else's turn they already aim
 * and turn the character around, which nobody else sees before it walks or shoots.
 */
export const createControls = ({ playerId, act, onCharge }: TControlsOptions) => {
  /** With how long each has been down. */
  const held = new Map<TControl, number>();
  const watchers = new Set<(aim: TAim) => void>();
  /** Only in one's own turn. */
  let character: TCharacter | undefined;
  /** Alive in a match that goes on. */
  let canAim = false;
  /** The turn of one's own shot, until the screen has shown all of it: nothing can be aimed. */
  let firedTurn: number | undefined;
  /** Above the ground the character lies on, so that the weapon turns with the body. */
  let elevation = START_ELEVATION;
  let slope = 0;
  let weapon = WEAPONS[0];
  let abilities: TCharacter['abilities'];
  let facing: TCharacter['facing'] = 1;
  /** What the server said last. */
  let knownFacing: TCharacter['facing'] | undefined;
  /** How long the shot has been charged. */
  let charged: number | undefined;
  let isGhost = false;
  let canGive = false;
  let isWaiting = false;
  let turn: number | undefined;
  /** What came since a new turn of one's own, until the screen shows it. */
  const unsettled: { state: TMatchState; events: TMatchEvent[] }[] = [];
  /** A tap that has not been walked yet, even when the key is up again. */
  let tapped: TCharacter['facing'] | undefined;
  /** That tap is to the other side. */
  let isTurning = false;

  const isRepeating = (control: TControl) => (held.get(control) ?? 0) > HOLD_DELAY;
  const getAngle = () => toAngle(Math.round(elevation) + slope * facing, facing);
  const getAim = (): TAim => {
    const [lowest, highest] = weapon ? getElevations(weapon, slope, facing, abilities) : [0, 90];
    return {
      angle: getAngle(),
      facing,
      power: getPower(charged ?? 0),
      range: [toAngle(lowest, facing), toAngle(highest, facing)],
      slope,
    };
  };
  const clampElevation = () => {
    if (!weapon) return;
    const [lowest, highest] = getElevations(weapon, 0, 1, abilities);
    elevation = Math.min(highest, Math.max(lowest, elevation));
  };
  const announce = () => {
    for (const watcher of watchers) watcher(getAim());
  };
  const send = (action: TMatchAction) => {
    isWaiting = true;
    act(action);
  };
  const cancel = () => {
    held.clear();
    tapped = undefined;
    if (charged !== undefined) onCharge(false);
    charged = undefined;
    announce();
  };

  const sync = (state: TMatchState, events: TMatchEvent[]) => {
    turn = state.turn;
    const active = state.characters.find(({ id }) => id === state.activeId);
    const isMine = active?.id === playerId && active.health > 0 && !state.winner;
    const isSameTurn = isMine && character !== undefined;
    // Something is in the way: asking again while the key is held would only repeat that.
    if (isWaiting && !events.some(({ type }) => type === 'walk')) {
      held.delete('left');
      held.delete('right');
    }
    isWaiting = false;
    const wasMine = character !== undefined;
    character = isMine ? active : undefined;
    if (character) ({ slope } = character);
    const own = state.characters.find(({ id }) => id === playerId);
    canAim = own !== undefined && own.health > 0 && !state.winner;
    // Within a turn the keys know it before the server does, and between turns only they know it.
    if (own && !isSameTurn && own.facing !== knownFacing) ({ facing } = own);
    knownFacing = own?.facing;
    isGhost = Boolean(own?.ghost);
    canGive = canGiveItems(own, active);
    weapon = WEAPONS.find(({ id }) => id === own?.weaponId) ?? weapon;
    abilities = own?.abilities;
    clampElevation();
    if (wasMine && !isMine) {
      cancel();
      return;
    }
    if (isMine && !wasMine) {
      // Held to look that way, not to walk.
      held.delete('left');
      held.delete('right');
    }
    announce();
  };

  return {
    /**
     * Takes in the newest state before it has been played back, so that walking does not stutter. A
     * new turn of one's own waits for `settle`: the shot before it may still have to land.
     */
    sync: (state: TMatchState, events: TMatchEvent[]) => {
      const isNewTurn = state.activeId === playerId && state.turn !== turn;
      if (isNewTurn || unsettled.length > 0) unsettled.push({ state, events });
      else sync(state, events);
    },
    /** The screen shows this state now. */
    settle: (state: TMatchState) => {
      if (state.turn !== firedTurn) firedTurn = undefined;
      const [next] = unsettled;
      if (next?.state !== state) return;
      unsettled.shift();
      sync(state, next.events);
    },
    /** The server refused the last action. */
    fail: () => {
      isWaiting = false;
      firedTurn = undefined;
      cancel();
    },
    press: (control: TControl) => {
      if (!canAim || firedTurn !== undefined || held.has(control)) return;
      if (control === 'fire' && !character) return;
      // While a shot is charged only its angle can still be changed.
      if (held.has('fire') && control !== 'up' && control !== 'down') return;
      held.set(control, 0);
      if (control === 'left' || control === 'right') {
        const direction = control === 'left' ? -1 : 1;
        if (character) {
          tapped = direction;
          isTurning = direction !== facing;
        }
        facing = direction;
      }
      if (control === 'up') elevation += TAP_ANGLE;
      if (control === 'down') elevation -= TAP_ANGLE;
      clampElevation();
      announce();
    },
    release: (control: TControl) => {
      held.delete(control);
      if (control !== 'fire' || charged === undefined) return;
      send({ type: 'shoot', facing, angle: getAngle(), power: getPower(charged) });
      charged = undefined;
      firedTurn = turn;
      held.clear();
      tapped = undefined;
      announce();
    },
    /** Lets go of everything without shooting. */
    cancel,
    pass: () => {
      if (character && !isWaiting) send({ type: 'pass' });
    },
    useItem: (slot: number) => {
      if (character || canGive) act({ type: 'use', slot });
    },
    dropItem: (slot: number) => {
      act({ type: 'drop', slot });
    },
    /** Sends one's own ghost to a place on the map. */
    haunt: ({ x, y }: { x: number; y: number }) => {
      if (isGhost) act({ type: 'haunt', x: Math.max(0, x), y: Math.max(0, y) });
    },
    /** Pays with the charge for a special shot. There is no way back, as with an item. */
    useSpecial: () => {
      if (character?.charge === MAX_CHARGE) act({ type: 'special' });
    },
    /**
     * `playbackLeft` is how long until the screen shows the newest state, and `shownSlope` how the
     * character lies on it: between one's own turns the aim follows that, hole by hole.
     */
    update: (elapsed: number, playbackLeft: number, shownSlope = slope) => {
      if ((!character || firedTurn !== undefined) && shownSlope !== slope) {
        slope = shownSlope;
        announce();
      }
      if (held.size === 0 && !tapped) return;
      for (const [control, time] of held) held.set(control, time + elapsed);
      // The tap was the first degree.
      const isRaising = (control: TControl) => (held.get(control) ?? 0) * AIM_SPEED > 1000;
      const raised = Number(isRaising('up')) - Number(isRaising('down'));
      elevation += (raised * AIM_SPEED * elapsed) / 1000;
      clampElevation();
      if (!character) {
        announce();
        return;
      }

      if (held.has('fire') && !isWaiting && playbackLeft <= 0) {
        if (charged === undefined) onCharge(true);
        charged = (charged ?? 0) + elapsed;
        if (charged >= 2 * CHARGE_TIME) {
          // Held for too long: the shot is missed. The key does nothing more until it is pressed again.
          cancel();
          send({ type: 'pass' });
          return;
        }
      }
      const direction = tapped ?? Number(isRepeating('right')) - Number(isRepeating('left'));
      // Whoever wants to shoot stops walking, even with the other key still down.
      const canMove = !isWaiting && !held.has('fire') && playbackLeft <= WALK_LOOKAHEAD;
      if (canMove && tapped && isTurning) {
        // Not waited for: the answer has no walk in it, which would let go of the key.
        act({ type: 'move', direction: tapped, distance: 0 });
        tapped = undefined;
      } else if (canMove && character.stamina > 0 && (direction === 1 || direction === -1)) {
        facing = direction;
        const distance = Math.min(tapped ? TAP_STEP : WALK_STEP, character.stamina);
        tapped = undefined;
        send({ type: 'move', direction, distance });
      }
      announce();
    },
    /** Undefined when it is someone else's turn. */
    getAim: () => character && getAim(),
    /** Which way the player sees the own character look. Undefined when it cannot aim any more. */
    getFacing: () => (canAim ? facing : undefined),
    /** Calls back now and whenever the aim changes. Returns how to stop. */
    watch: (watcher: (aim: TAim) => void) => {
      watchers.add(watcher);
      watcher(getAim());
      return () => {
        watchers.delete(watcher);
      };
    },
  };
};

export type TControls = ReturnType<typeof createControls>;
