import { useRef, useState } from 'react';

import {
  getDirection,
  type TDirection,
} from '@/pages/match/components/MatchBoard/components/DirectionPad/helpers/get-direction';
import type { TControls } from '@/pages/match/components/MatchBoard/helpers/controls';

export const useDirectionPad = (controls: TControls) => {
  /** Several moves can come before React draws the first. */
  const directionRef = useRef<TDirection>(undefined);
  const [direction, setDirection] = useState<TDirection>();
  const steer = (next: TDirection | undefined) => {
    const last = directionRef.current;
    if (next === last) return;
    if (last) controls.release(last);
    if (next) controls.press(next);
    directionRef.current = next;
    setDirection(next);
  };
  const follow = ({ currentTarget, clientX, clientY }: React.PointerEvent) => {
    const { left, top, width } = currentTarget.getBoundingClientRect();
    const radius = width / 2;
    steer(
      getDirection(
        (clientX - left) / radius - 1,
        (clientY - top) / radius - 1,
        directionRef.current,
      ),
    );
  };
  return {
    direction,
    onPointerDown: (event: React.PointerEvent) => {
      event.currentTarget.setPointerCapture(event.pointerId);
      follow(event);
    },
    onPointerMove: (event: React.PointerEvent) => {
      if (event.currentTarget.hasPointerCapture(event.pointerId)) follow(event);
    },
    /** The finger is up, or the system took it away. */
    onLostPointerCapture: () => {
      steer(undefined);
    },
  };
};
