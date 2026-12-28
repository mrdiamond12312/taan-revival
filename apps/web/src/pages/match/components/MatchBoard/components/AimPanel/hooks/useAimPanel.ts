import { useEffect, useRef, useState } from 'react';

import type { TControls } from '@/pages/match/components/MatchBoard/helpers/controls';

/** That of the original's `gui_angle_range`. */
const RANGE_COLOR = '#f7ffa980';

/** Where the last shot went, and the number while the aim is the same again. */
const LAST_COLOR = '#ffe600';

/** Up from the ground by as much, to either side: 65 is like 115. */
export const isSameAngle = (one: number, other: number): boolean =>
  Math.round(one) === Math.round(other) || Math.round(one) === Math.round(180 - other);

/** In percent. A click on the mark takes it away, anywhere else moves it there. */
export const moveMark = (mark: number | undefined, clicked: number): number | undefined =>
  mark !== undefined && Math.abs(mark - clicked) <= 1 ? undefined : clicked;

/** Writes the aim straight to the page: it changes every frame while a key is held. */
export const useAimPanel = (controls: TControls, turn: number | undefined) => {
  const dialRef = useRef<HTMLDivElement>(null);
  const rangeRef = useRef<HTMLDivElement>(null);
  const groundRef = useRef<HTMLImageElement>(null);
  const lastNeedleRef = useRef<HTMLImageElement>(null);
  const needleRef = useRef<HTMLImageElement>(null);
  const angleRef = useRef<HTMLSpanElement>(null);
  const gaugeRef = useRef<HTMLDivElement>(null);
  const fillRef = useRef<HTMLDivElement>(null);
  const lastFillRef = useRef<HTMLDivElement>(null);
  /** The power of this turn's shot, which stays on the gauge until the next turn. */
  const shotPowerRef = useRef(0);
  /** Where the player wants to let go, in percent. Stays until the match is over. */
  const [mark, setMark] = useState<number>();

  useEffect(() => {
    let lastPower = 0;
    let chargedAngle = 0;
    let lastAngle: number | undefined;
    return controls.watch(({ angle, facing, power, range, slope }) => {
      const degrees = String(Math.round(angle));
      const percent = String(Math.round(power * 100));
      dialRef.current?.setAttribute('aria-valuenow', degrees);
      if (needleRef.current) needleRef.current.style.rotate = `${-angle}deg`;
      if (groundRef.current) groundRef.current.style.rotate = `${-slope}deg`;
      if (rangeRef.current) {
        // A gradient starts at the top and goes clockwise.
        const from = 90 - Math.max(...range);
        const width = Math.abs(range[1] - range[0]);
        rangeRef.current.style.backgroundImage = `conic-gradient(from ${from}deg, ${RANGE_COLOR} ${width}deg, transparent 0)`;
      }
      // The shot was let go: its angle stays, to aim the next one by, and so does its power.
      const isLetGo = power === 0 && lastPower > 0;
      if (isLetGo) {
        lastAngle = chargedAngle;
        shotPowerRef.current = lastPower;
        if (lastNeedleRef.current) {
          lastNeedleRef.current.hidden = false;
          lastNeedleRef.current.style.rotate = `${-lastAngle}deg`;
        }
      }
      if (power > 0) chargedAngle = angle;
      lastPower = power;
      // As the original counts it: up from the ground, whichever way the character looks.
      if (angleRef.current) {
        angleRef.current.textContent = String(Math.round(facing === 1 ? angle : 180 - angle));
        const isLast = lastAngle !== undefined && isSameAngle(angle, lastAngle);
        angleRef.current.style.color = isLast ? LAST_COLOR : '';
      }
      gaugeRef.current?.setAttribute('aria-valuenow', percent);
      const shown = power > 0 ? power : shotPowerRef.current;
      if (fillRef.current) fillRef.current.style.width = `${shown * 100}%`;
    });
  }, [controls]);

  useEffect(() => {
    if (shotPowerRef.current === 0) return;
    if (lastFillRef.current) lastFillRef.current.style.width = `${shotPowerRef.current * 100}%`;
    if (fillRef.current) fillRef.current.style.width = '0';
    shotPowerRef.current = 0;
  }, [turn]);

  return {
    dialRef,
    rangeRef,
    groundRef,
    lastNeedleRef,
    needleRef,
    angleRef,
    gaugeRef,
    fillRef,
    lastFillRef,
    mark,
    onMark: (event: React.PointerEvent) => {
      const { left, width } = event.currentTarget.getBoundingClientRect();
      const clicked = Math.round(((event.clientX - left) / width) * 100);
      setMark((current) => moveMark(current, clicked));
    },
  };
};
