import { AFTERMATH, type TMatchEvent } from '@taan/game';

import type { TPoint } from '@/game/camera';
import type { TMatchUpdate } from '@/services/session/services';

export type TTimedEvent = Extract<TMatchEvent, { duration: number }>;

type TPlaybackHandlers = {
  /** Once for each event, in order, when its time comes. */
  onEvent: (event: TMatchEvent) => void;
  /** After `onEvent`, for each step an event lasts. Always ends with exactly 1. */
  onProgress: (event: TTimedEvent, progress: number) => void;
  /** Once all events of an update have been shown. */
  onSettle: (update: TMatchUpdate) => void;
};

const getDuration = (events: TMatchEvent[]) => {
  const end = Math.max(0, ...events.map((e) => e.at + ('duration' in e ? e.duration : 0)));
  return events.some(({ type }) => type === 'explode') ? end + AFTERMATH : end;
};

/** The point part of the way along a path whose points are equally far apart in time. */
export const samplePath = (path: TPoint[], progress: number): TPoint | undefined => {
  const position = progress * (path.length - 1);
  const from = path[Math.floor(position)];
  const to = path[Math.ceil(position)];
  if (!from || !to) return undefined;
  const share = position % 1;
  return { x: from.x + (to.x - from.x) * share, y: from.y + (to.y - from.y) * share };
};

/** Shows the updates one after the other. Time only moves through `advance`. */
export const createPlayback = ({ onEvent, onProgress, onSettle }: TPlaybackHandlers) => {
  const queue: (TMatchUpdate & { duration: number })[] = [];
  let elapsed = 0;
  let startedCount = 0;

  const show = (events: TMatchEvent[], from: number) => {
    for (const [index, event] of events.entries()) {
      if (event.at > elapsed) return;
      const isNew = index >= startedCount;
      if (isNew) {
        startedCount++;
        onEvent(event);
      }
      if (!('duration' in event)) continue;
      const isOver = event.at + event.duration <= from;
      if (isNew || !isOver) {
        onProgress(event, Math.min(1, (elapsed - event.at) / Math.max(1, event.duration)));
      }
    }
  };

  return {
    add: (update: TMatchUpdate) => {
      const events = update.events.toSorted((a, b) => a.at - b.at);
      queue.push({ ...update, events, duration: getDuration(events) });
    },
    advance: (by: number) => {
      let left = by;
      for (let update = queue[0]; update; update = queue[0]) {
        const from = elapsed;
        elapsed += left;
        show(update.events, from);
        if (elapsed < update.duration) return;
        left = elapsed - update.duration;
        elapsed = 0;
        startedCount = 0;
        queue.shift();
        onSettle(update);
      }
    },
    getRemaining: () => queue.reduce((sum, { duration }) => sum + duration, 0) - elapsed,
  };
};
