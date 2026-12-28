import { moveGhosts } from './ghosts';
import { addTurnBox, chargeForTurn, getGaugeItems } from './items';
import { hasItems, type TMatchEvent, type TMatchState } from './match';
import { INTRO } from './protocol';
import { drawRandom } from './random';
import { getTurnStamina, passStatuses } from './statuses';
import { MAX_WIND } from './weapons';

const WIND_STEPS = 10;
/** At most this much from one turn to the next: the user's rule. */
const WIND_CHANGE = 2;

/** A whole number of tenths, each as likely. */
export const drawWind = (state: TMatchState): number =>
  Math.floor(drawRandom(state) * (2 * MAX_WIND * WIND_STEPS + 1)) / WIND_STEPS - MAX_WIND;

/** Each tenth from as much weaker to as much stronger is as likely, but never past the strongest. */
const changeWind = (state: TMatchState): number => {
  const change = WIND_CHANGE * WIND_STEPS;
  const steps = Math.floor(drawRandom(state) * (2 * change + 1)) - change;
  const wind = Math.round(state.wind * WIND_STEPS + steps) / WIND_STEPS;
  return Math.min(MAX_WIND, Math.max(-MAX_WIND, wind)) + 0;
};

/** Shows all the living before the first turn, from left to right. */
export const introduce = ({ characters }: TMatchState): TMatchEvent => {
  const living = characters.filter(({ health }) => health > 0).sort((a, b) => a.x - b.x);
  const duration = Math.min(living.length * INTRO.each, INTRO.all);
  return { type: 'intro', at: 0, ids: living.map(({ id }) => id), duration };
};

/** Sets the winner when at most one team is left. */
export const finishMatch = (state: TMatchState, at: number, events: TMatchEvent[]): boolean => {
  const teams = new Set(state.characters.filter((c) => c.health > 0).map(({ team }) => team));
  if (teams.size > 1) return false;
  const [winner = 'draw'] = teams;
  state.winner = winner;
  events.push({ type: 'end', at, winner });
  return true;
};

/**
 * Hands the turn over as the original does: to the other team's next living character, each team
 * going round its own. `characters` is kept in order of play for this, so whoever just played
 * moves to the end.
 */
export const startNextTurn = (state: TMatchState, at: number, events: TMatchEvent[]): void => {
  const played = state.characters.filter(({ id }) => id === state.activeId);
  state.characters = [...state.characters.filter(({ id }) => id !== state.activeId), ...played];

  for (const character of played) {
    character.usedItems = [];
    character.lastWind = state.wind;
  }

  const living = state.characters.filter(({ health, monsterId }) => health > 0 && !monsterId);
  const next = living.find(({ team }) => team !== played[0]?.team) ?? living[0];
  if (!next) return;

  // First, as what they catch may fill the gauge.
  moveGhosts(state, at, events);
  passStatuses(state, played, next, at, events);
  next.stamina = getTurnStamina(next);
  chargeForTurn(next);
  if (!hasItems(state.mode)) next.usedItems = getGaugeItems(state.gauges[next.team]);
  state.activeId = next.id;
  state.turn++;
  state.wind = changeWind(state);
  addTurnBox(state);
  events.push({ type: 'turn', at, activeId: next.id, wind: state.wind });
};
