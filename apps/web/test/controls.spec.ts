import type { TCharacter, TMatchAction, TMatchEvent, TMatchState } from '@taan/game';
import { beforeEach, describe, expect, it } from 'vitest';

import {
  isSameAngle,
  moveMark,
} from '@/pages/match/components/MatchBoard/components/AimPanel/hooks/useAimPanel';
import {
  createControls,
  getPower,
  type TControls,
  toAngle,
} from '@/pages/match/components/MatchBoard/helpers/controls';

const createState = (activeId: string, change: Partial<TCharacter> = {}): TMatchState => {
  const character = {
    name: '',
    y: 0,
    facing: 1 as const,
    health: 1000,
    maxHealth: 1000,
    stamina: 150,
    slope: 0,
    items: [],
    usedItems: [],
    statuses: {},
    score: { kills: 0, damage: 0, assists: 0, shots: 0, hits: 0 },
    hurtBy: [],
    weaponId: 'cannon',
    lastWind: 0,
    charge: 0,
  } satisfies Partial<TCharacter>;
  return {
    mode: 'item',
    mapId: 'one',
    seed: 1,
    turn: 1,
    wind: 0,
    activeId,
    characters: [
      { ...character, id: 'other', team: 2, x: 100 },
      { ...character, id: 'me', team: 1, x: 0, ...change },
    ],
    craters: [],
    boxes: [],
    gauges: { 1: 0, 2: 0 },
  };
};
const walk: TMatchEvent = { type: 'walk', at: 0, id: 'me', path: [], duration: 200 };

let sent: TMatchAction[] = [];
let charges: boolean[] = [];
let controls: TControls;

beforeEach(() => {
  sent = [];
  charges = [];
  controls = createControls({
    playerId: 'me',
    act: (action) => sent.push(action),
    onCharge: (isCharging) => charges.push(isCharging),
  });
  const state = createState('me');
  controls.sync(state, []);
  controls.settle(state);
});

describe('createControls', () => {
  it('says when a shot begins to be charged, and when it is given up', () => {
    controls.press('fire');
    controls.update(100, 0);
    controls.update(100, 0);
    expect(charges).toEqual([true]);
    controls.release('fire');
    expect(charges).toEqual([true]);
    const next = { ...createState('me'), turn: 2 };
    controls.sync(next, []);
    controls.settle(next);
    controls.press('fire');
    controls.update(100, 0);
    controls.cancel();
    expect(charges).toEqual([true, true, false]);
  });

  it('mirrors the angle for a character that looks left', () => {
    expect(toAngle(30, 1)).toBe(30);
    expect(toAngle(30, -1)).toBe(150);
  });

  it('aims as far up and down as the weapon can', () => {
    controls.press('up');
    controls.update(50, 0);
    expect(controls.getAim()?.angle).toBe(46);
    controls.update(200, 0);
    expect(controls.getAim()?.angle).toBe(49);
    controls.update(9000, 0);
    expect(controls.getAim()?.angle).toBe(55);
    controls.release('up');
    controls.press('down');
    controls.update(9000, 0);
    expect(controls.getAim()?.angle).toBe(25);
  });

  it('turns the aim with the ground the character lies on', () => {
    controls.sync(createState('me', { slope: 20 }), []);
    expect(controls.getAim()).toMatchObject({ angle: 65, range: [45, 75], slope: 20 });
    controls.press('left');
    expect(controls.getAim()).toMatchObject({ angle: 155, range: [175, 145] });
  });

  it('keeps the aim until the shot before a new turn has landed', () => {
    controls.sync(createState('other'), []);
    const hit = { ...createState('me', { slope: 20 }), turn: 2 };
    const gift = { ...createState('me', { slope: 20, charge: 100 }), turn: 2 };
    controls.sync(hit, []);
    controls.sync(gift, []);
    let slope: number | undefined;
    controls.watch((aim) => {
      slope = aim.slope;
    });
    expect(slope).toBe(0);
    expect(controls.getAim()).toBeUndefined();
    controls.settle(hit);
    expect(controls.getAim()?.slope).toBe(20);
    controls.settle(gift);
    controls.useSpecial();
    expect(sent).toEqual([{ type: 'special' }]);
  });

  it('charges up to full power and back to none, as fast as in videos of the original', () => {
    const measured = [
      [1110, 0.277],
      [2050, 0.506],
      [2310, 0.587],
      [2450, 0.63],
      [2580, 0.681],
      [2710, 0.736],
    ] as const;
    for (const [time, power] of measured) {
      expect(Math.abs(getPower(time) - power)).toBeLessThan(0.015);
    }
    expect(getPower(3200)).toBe(1);
    expect(getPower(3200) - getPower(3100)).toBeGreaterThan(2 * getPower(100));
    expect(getPower(3200 + 900)).toBeCloseTo(getPower(3200 - 900));
    expect(getPower(6400)).toBe(0);
    expect(getPower(9000)).toBe(0);
  });

  it('charges while held, and shoots once on release', () => {
    controls.press('fire');
    controls.update(1000, 0);
    expect(controls.getAim()?.power).toBeCloseTo(0.25);
    controls.update(2200, 0);
    controls.release('fire');
    controls.release('fire');
    expect(sent).toEqual([{ type: 'shoot', facing: 1, angle: 45, power: 1 }]);
    controls.press('fire');
    controls.update(500, 0);
    controls.release('fire');
    expect(sent).toHaveLength(1);
  });

  it('uses a full charge for a special shot, only in its own turn', () => {
    controls.useSpecial();
    expect(sent).toEqual([]);
    controls.sync(createState('me', { charge: 100 }), []);
    controls.useSpecial();
    controls.sync(createState('other'), []);
    controls.useSpecial();
    expect(sent).toEqual([{ type: 'special' }]);
  });

  it('can still change the angle while the shot is charged, but not walk or turn', () => {
    controls.press('up');
    controls.press('fire');
    controls.press('left');
    controls.update(50, 0);
    expect(controls.getAim()).toMatchObject({ facing: 1, angle: 46 });
    controls.release('up');
    controls.press('down');
    controls.update(200, 0);
    controls.release('fire');
    expect(sent).toMatchObject([{ type: 'shoot', facing: 1, angle: 42 }]);
  });

  it('knows an angle again, to either side', () => {
    expect([isSameAngle(65, 115), isSameAngle(65.2, 65), isSameAngle(65, 64)]).toEqual([
      true,
      true,
      false,
    ]);
  });

  it('loses the turn when the shot is held until there is no power left', () => {
    controls.press('fire');
    controls.update(6300, 0);
    expect(sent).toEqual([]);
    controls.update(200, 0);
    controls.update(200, 0);
    controls.release('fire');
    expect(sent).toEqual([{ type: 'pass' }]);
    expect(controls.getAim()?.power).toBe(0);
  });

  it('does not shoot when the charge is cancelled or playback is running', () => {
    controls.press('fire');
    controls.update(500, 0);
    controls.cancel();
    controls.release('fire');
    controls.press('fire');
    controls.update(500, 300);
    controls.release('fire');
    expect(sent).toEqual([]);
  });

  it('walks a small step for a tap, however short, and goes on while the key is held', () => {
    const tap = { type: 'move', direction: -1, distance: 2 };
    controls.sync(createState('other'), []);
    controls.sync(createState('me', { facing: -1 }), []);
    controls.press('left');
    controls.release('left');
    controls.update(16, 0);
    controls.update(16, 0);
    expect(sent).toEqual([tap]);
    controls.sync(createState('me', { facing: -1 }), [walk]);
    controls.update(500, 0);
    expect(sent).toHaveLength(1);

    controls.press('left');
    controls.update(16, 0);
    controls.sync(createState('me', { facing: -1 }), [walk]);
    controls.update(100, 0);
    expect(sent).toEqual([tap, tap]);
    controls.update(100, 200);
    expect(sent).toHaveLength(2);
    controls.update(16, 20);
    expect(sent.at(-1)).toEqual({ ...tap, distance: 6 });
  });

  it('only turns around for a tap to the other side, and walks once the key is held', () => {
    controls.press('left');
    controls.update(16, 0);
    // The answer has no walk in it.
    controls.sync(createState('me', { facing: -1 }), []);
    controls.update(100, 0);
    expect(sent).toEqual([{ type: 'move', direction: -1, distance: 0 }]);
    controls.update(50, 0);
    expect(sent.at(-1)).toEqual({ type: 'move', direction: -1, distance: 6 });
  });

  it('keeps looking where the keys say when an older state comes in', () => {
    controls.press('left');
    controls.sync(createState('me'), []);
    expect(controls.getAim()?.facing).toBe(-1);
  });

  it('shoots after walking, even with the walking key still down', () => {
    controls.press('right');
    controls.update(16, 0);
    controls.sync(createState('me'), [walk]);
    controls.update(200, 200);
    controls.press('fire');
    controls.update(16, 20);
    controls.update(1000, 0);
    controls.release('fire');
    expect(sent.map(({ type }) => type)).toEqual(['move', 'shoot']);
  });

  it('stops at a wall and without stamina', () => {
    controls.press('right');
    controls.update(16, 0);
    controls.sync(createState('me'), []);
    controls.update(16, 0);
    expect(sent).toHaveLength(1);

    controls.sync(createState('me', { stamina: 0 }), [walk]);
    controls.press('right');
    controls.update(16, 0);
    expect(sent).toHaveLength(1);
  });

  it('does nothing in the turn of someone else, and drops the charge when the turn ends', () => {
    controls.press('fire');
    controls.update(500, 0);
    controls.sync(createState('other'), []);
    controls.release('fire');
    controls.press('left');
    controls.update(16, 0);
    controls.pass();
    expect(sent).toEqual([]);
    expect(controls.getAim()).toBeUndefined();
  });

  it('aims and turns around in the turn of someone else, without telling anyone', () => {
    controls.sync(createState('other'), []);
    controls.press('left');
    controls.press('up');
    controls.update(200, 0);
    // Someone else walks: the keys stay down.
    controls.sync(createState('other'), [{ ...walk, id: 'other' }]);
    controls.update(9000, 0);
    controls.press('fire');
    controls.update(500, 0);
    controls.release('fire');
    expect(controls.getFacing()).toBe(-1);
    expect(sent).toEqual([]);

    const mine = { ...createState('me'), turn: 2 };
    controls.sync(mine, []);
    controls.settle(mine);
    controls.update(500, 0);
    expect(sent).toEqual([]);
    expect(controls.getAim()).toMatchObject({ facing: -1, angle: 125 });
    controls.press('fire');
    controls.update(1000, 0);
    controls.release('fire');
    expect(sent).toMatchObject([{ type: 'shoot', facing: -1, angle: 125 }]);
  });

  it('cannot aim while its own shot is shown, but leans with the ground', () => {
    let angle: number | undefined;
    controls.watch((aim) => {
      ({ angle } = aim);
    });
    controls.press('fire');
    controls.update(500, 0, 0);
    controls.release('fire');
    const next = { ...createState('other', { slope: 20 }), turn: 2 };
    controls.sync(next, []);
    controls.press('left');
    controls.press('up');
    controls.update(100, 900, 10);
    expect([controls.getFacing(), angle]).toEqual([1, 55]);
    controls.update(100, 500, 20);
    expect(angle).toBe(65);
    controls.settle(next);
    controls.press('left');
    expect(controls.getFacing()).toBe(-1);
  });

  it('cannot aim once it is dead', () => {
    controls.sync(createState('other', { health: 0 }), []);
    controls.press('left');
    expect(controls.getFacing()).toBeUndefined();
  });

  it('can act again after the server refused', () => {
    controls.pass();
    controls.pass();
    expect(sent).toHaveLength(1);
    controls.fail();
    controls.pass();
    expect(sent).toHaveLength(2);
  });
});

it('gives items to the captain, and throws them away whoever has the turn', () => {
  const give = (isCaptain: boolean) => {
    const state = createState('other');
    const characters = state.characters.map((c) =>
      c.id === 'other' ? { ...c, team: 1 as const, isCaptain } : c,
    );
    controls.sync({ ...state, characters }, []);
    controls.useItem(0);
  };
  give(false);
  expect(sent).toEqual([]);
  controls.dropItem(1);
  give(true);
  expect(sent).toEqual([
    { type: 'drop', slot: 1 },
    { type: 'use', slot: 0 },
  ]);
});

it('marks a power, moves the mark, and takes it away', () => {
  expect(moveMark(undefined, 60)).toBe(60);
  expect(moveMark(60, 70)).toBe(70);
  expect(moveMark(0, 1)).toBeUndefined();
});
