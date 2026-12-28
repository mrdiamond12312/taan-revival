import { KILL_SCENE } from '@taan/game';
import { describe, expect, it } from 'vitest';

import { createDirector } from '@/pages/match/components/MatchBoard/helpers/createDirector';

const at = (x: number) => ({ x, y: 0 });

describe('createDirector', () => {
  it('stays on each explosion, then goes to the next missile', () => {
    const director = createDirector();
    director.fly(1, at(1));
    director.fly(0, at(0));
    director.follow(16);
    expect(director.getFocus()).toEqual(at(0));
    director.hit(0, at(10), 'cannon', false);
    director.follow(400);
    expect(director.getFocus()).toEqual(at(10));
    director.follow(200);
    expect(director.getFocus()).toEqual(at(1));
    director.hit(1, at(20), 'cannon', false);
    director.follow(600);
    expect(director.getFocus()).toEqual(at(20));
  });

  it('goes on to the others when one leaves the map', () => {
    const director = createDirector();
    director.fly(0, at(0));
    director.fly(1, at(1));
    director.follow(16);
    director.drop(0);
    director.follow(16);
    expect(director.getFocus()).toEqual(at(1));
  });

  it('does not leave the missile it follows for the explosion of another', () => {
    const director = createDirector();
    director.fly(0, at(0));
    director.fly(1, at(1));
    director.follow(16);
    director.hit(1, at(20), 'cannon', false);
    director.follow(16);
    expect(director.getFocus()).toEqual(at(0));
  });

  it('goes back to the shot soon after the player has looked around', () => {
    const director = createDirector();
    director.lookAway();
    director.follow(5000);
    expect(director.isAway()).toBe(true);
    director.fly(0, at(0));
    director.follow(16);
    director.lookAway();
    director.follow(500);
    expect(director.isAway()).toBe(true);
    director.follow(200);
    expect(director.isAway()).toBe(false);
  });

  it('shows each character before the first turn, which ends it', () => {
    const director = createDirector();
    director.show(at(1));
    director.follow(16);
    expect(director.getFocus()).toEqual(at(1));
    director.show(at(2));
    director.follow(16);
    expect(director.getFocus()).toEqual(at(2));
    director.reset();
    expect(director.getFocus()).toBeUndefined();
  });

  it('follows nothing while the camera is free', () => {
    const director = createDirector();
    director.setFree(true);
    director.kill(() => at(5));
    director.follow(5000);
    director.lookBack();
    expect(director.isAway()).toBe(true);
    expect(director.getZoom()).toBe(1);
    director.setFree(false);
    expect(director.isAway()).toBe(false);
  });

  it('shows a kill from near and slowly, for as long as the server waits', () => {
    const director = createDirector();
    director.kill(() => at(5));
    expect(director.getFocus()).toEqual(at(5));
    expect(director.getZoom()).toBe(KILL_SCENE.zoom);
    let real = 0;
    let shown = 0;
    while (director.getZoom() > 1) {
      real += 10;
      shown += director.slowDown(10);
    }
    expect(real).toBe(KILL_SCENE.delay + KILL_SCENE.duration);
    expect(real - shown).toBeCloseTo(KILL_SCENE.duration * (1 - KILL_SCENE.speed));
    expect(director.slowDown(10)).toBe(10);
  });
});
