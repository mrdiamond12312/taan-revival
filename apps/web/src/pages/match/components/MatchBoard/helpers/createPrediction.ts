import { applyAction, findChange, type TMatchAction, type TTerrain } from '@taan/game';

import type { TMatchUpdate } from '@/services/session/services';

type TStep = { action: TMatchAction; update: TMatchUpdate };

/**
 * Walks one's own character by the server's rules before the server has answered, so that a slow
 * connection is not felt. The server still decides: where it says something else, that counts.
 */
export const createPrediction = (playerId: string, getTerrain: () => TTerrain | undefined) => {
  /** The last the server said. */
  let known: TMatchUpdate | undefined;
  /** Shown already, but not answered yet. */
  let steps: TStep[] = [];

  /** Undefined where only the server can tell: when it ends the turn, as a deadly fall does. */
  const follow = (update: TMatchUpdate, action: TMatchAction): TMatchUpdate | undefined => {
    const terrain = getTerrain();
    // Moving never digs, so the terrain stays as it is.
    const result = terrain && applyAction(update.state, terrain, action);
    if (!result?.ok || result.state.winner || result.state.turn !== update.state.turn) {
      return undefined;
    }
    return { ...update, state: result.state, events: result.events };
  };
  const findPlace = ({ state }: TMatchUpdate): string => {
    const { x, y, stamina, facing } = state.characters.find(({ id }) => id === playerId) ?? {};
    return JSON.stringify([state.turn, state.activeId, x, y, stamina, facing]);
  };

  return {
    /** What a move will do. Nothing happens, and there is nothing to send, without any change. */
    predict: (action: TMatchAction): { update: TMatchUpdate; isChange: boolean } | undefined => {
      const before = steps.at(-1)?.update ?? known;
      if (before?.state.activeId !== playerId) return undefined;
      const update = follow(before, action);
      if (!update) return undefined;
      const isChange = findPlace(update) !== findPlace(before);
      if (isChange) steps.push({ action, update });
      return { update, isChange };
    },
    /** What is new in an update of the server, on top of the steps it has not answered yet. */
    receive: (next: TMatchUpdate): TMatchUpdate | undefined => {
      const shown = steps.at(-1)?.update;
      const before = known;
      known = next;
      if (!shown || !before) return next;
      const place = findPlace(next);
      const answered = steps.findIndex(({ update }) => findPlace(update) === place);
      const left = steps.slice(answered + 1);
      steps = [];
      // It is somewhere else than any step led to.
      if (answered < 0 && findPlace(before) !== place) return next;

      let latest = next;
      for (const { action } of left) {
        const update = follow(latest, action);
        if (!update) {
          steps = [];
          return next;
        }
        latest = update;
        steps.push({ action, update });
      }
      const events = next.events.filter(
        (event) => !((event.type === 'walk' || event.type === 'fall') && event.id === playerId),
      );
      const isSame = Object.keys(findChange(shown.state, latest.state)).length === 0;
      return isSame && events.length === 0 ? undefined : { ...latest, events };
    },
    /** The server refused something: back to what it said last, if more than that is shown. */
    reject: (): TMatchUpdate | undefined => {
      if (steps.length === 0) return undefined;
      steps = [];
      return known && { ...known, events: [] };
    },
  };
};
