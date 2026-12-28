import { Container, Graphics } from 'pixi.js';

import type { TPoint } from '@/game/camera';
import type { TEffect } from '@/pages/match/components/MatchBoard/helpers/effects';

const EDGE = '#1d110a';
/** From near to so far that it is about to be lost. */
const COLORS = ['#7dff5a', '#ffe14a', '#ff4a3a'];
/** Pixels between two pulses, and how far they get in a second. */
const GAP = 26;
const SPEED = 420;
/** How long what is left of it flickers once it is lost, in milliseconds. */
const STATIC_TIME = 380;
const SCATTER = 34;
const PIXEL = 3;
/** Where the squares of a wave are, in radians to both sides of its way. */
const ARC = [-0.8, -0.4, 0, 0.4, 0.8];

/**
 * The radio waves from a gun to the saucer that it steers: weaker the farther it gets, and lost at
 * `lostAt`, when they break up. `duration` is how long the shot flies, which may end before that.
 */
export const createSignal = (
  hand: TPoint,
  endAt: (time: number) => TPoint | undefined,
  { lostAt, duration }: { lostAt: number; duration: number },
): TEffect => {
  const root = new Container();
  const waves = new Graphics();
  root.addChild(waves);
  let time = 0;
  return {
    root,
    update: (elapsed) => {
      time += elapsed;
      const end = endAt(Math.min(time, lostAt));
      if (!end) return false;
      const lost = Math.max(0, Math.min(1, (time - lostAt) / STATIC_TIME));
      const used = Math.min(1, time / lostAt);
      const color = COLORS[Math.min(COLORS.length - 1, Math.floor(used * COLORS.length))];
      const length = Math.hypot(end.x - hand.x, end.y - hand.y);
      const angle = Math.atan2(end.y - hand.y, end.x - hand.x);
      const tick = Math.floor(time / 45);
      waves.clear();
      for (let at = ((time * SPEED) / 1000) % GAP; at < length; at += GAP) {
        const index = Math.round(at / GAP);
        // Drops out here and there: more of it the weaker it is.
        if ((index * 7 + tick * 5) % 11 < used ** 3 * 4 + lost * 6) continue;
        const aside = lost * SCATTER * Math.sin(index * 12.9 + tick * 4.1);
        const x = hand.x + Math.cos(angle) * at - Math.sin(angle) * aside;
        const y = hand.y + Math.sin(angle) * at + Math.cos(angle) * aside;
        const radius = 7 + 4 * Math.sin((Math.PI * at) / length);
        // Squares on a grid, as on the old screens that the saucer is from.
        const spots = ARC.map((turn) => ({
          x: Math.round((x + Math.cos(angle + turn) * radius) / PIXEL) * PIXEL,
          y: Math.round((y + Math.sin(angle + turn) * radius) / PIXEL) * PIXEL,
        }));
        for (const spot of spots) waves.rect(spot.x - 1, spot.y - 1, PIXEL + 2, PIXEL + 2);
        waves.fill(EDGE);
        for (const spot of spots) waves.rect(spot.x, spot.y, PIXEL, PIXEL);
        waves.fill(color);
      }
      root.alpha = 1 - lost ** 2;
      return time < lostAt ? time < duration : lost < 1;
    },
  };
};
