import { ABILITY, sumAbility } from './equipment';
import { addFirstBoxes, chargeForTurn } from './items';
import {
  hasCaptains,
  type TCharacter,
  type TMatchSetup,
  type TMatchState,
  type TTeam,
} from './match';
import { startLevel } from './mission-play';
import { leanOnGround } from './movement';
import { drawRandom } from './random';
import { getTurnStamina } from './statuses';
import { findGround } from './terrain';
import { drawWind } from './turn';
import { FIRST_WEAPON, RANDOM_WEAPON, WEAPONS } from './weapons';

/** The original's health at the start of a match. */
export const MAX_HEALTH = 1000;

/** Nobody starts closer than this to anyone, as long as the map has room. */
const MIN_START_DISTANCE = 250;

/** One for each team, as likely as any other of those who asked, or else of all. */
const chooseCaptains = (state: TMatchState, volunteers: string[]): void => {
  for (const team of [1, 2] as const) {
    const members = state.characters.filter((character) => character.team === team);
    const asked = members.filter(({ id }) => volunteers.includes(id));
    const choices = asked.length > 0 ? asked : members;
    const captain = choices[Math.floor(drawRandom(state) * choices.length)];
    if (captain) captain.isCaptain = true;
  }
};

/** Throws when there are no players, or no spawn has ground under it. */
export const createMatch = (setup: TMatchSetup): TMatchState => {
  const { mode, mission, mapId, terrain, players } = setup;
  const spawns = setup.spawns.flatMap(({ x, y, team }) => {
    const column = Math.round(x);
    const ground = findGround(terrain, column, Math.round(y));
    return ground === undefined ? [] : [{ x: column, y: ground, team }];
  });

  const random = { seed: setup.seed >>> 0 };
  const free = [...spawns];
  const taken: number[] = [];
  const characters = players.map((player): TCharacter => {
    const { id, name, team, weaponId, outfit, dyes, sex, level, exp, abilities = [] } = player;
    // shortcut: with more players than spawns, some share one; spread them out if it matters.
    if (free.length === 0) free.push(...spawns);
    const [candidates = free] = [team, 0]
      .map((wanted) => free.filter((spawn) => spawn.team === wanted))
      .filter((matching) => matching.length > 0);
    const distant = candidates.filter((spawn) =>
      taken.every((other) => Math.abs(other - spawn.x) >= MIN_START_DISTANCE),
    );
    const choice = distant.length > 0 ? distant : candidates;
    const spawn = choice[Math.floor(drawRandom(random) * choice.length)];
    if (!spawn) throw new Error(`Map ${mapId} has no spawn with ground under it`);
    free.splice(free.indexOf(spawn), 1);
    taken.push(spawn.x);
    const ownWeapon =
      weaponId === RANDOM_WEAPON
        ? (WEAPONS[Math.floor(drawRandom(random) * WEAPONS.length)]?.id ?? FIRST_WEAPON)
        : weaponId;
    const health = MAX_HEALTH + sumAbility(abilities, ABILITY.health);
    return {
      id,
      name,
      team,
      x: spawn.x,
      y: spawn.y,
      facing: spawn.x < terrain.width / 2 ? 1 : -1,
      health,
      maxHealth: health,
      stamina: 0,
      slope: 0,
      items: [],
      usedItems: [],
      weaponId: ownWeapon,
      ...(outfit && { outfit }),
      ...(dyes && { dyes }),
      ...(sex && { sex }),
      ...(level && { level }),
      ...(exp !== undefined && { exp }),
      ...(abilities.length > 0 && { abilities }),
      lastWind: 0,
      // Whether it is for the start or for every gain is not known.
      charge: sumAbility(abilities, ABILITY.charge),
      statuses: {},
      score: { kills: 0, damage: 0, assists: 0, shots: 0, hits: 0 },
      hurtBy: [],
    };
  });

  const state: TMatchState = {
    mode,
    mapId,
    seed: random.seed,
    turn: 1,
    wind: 0,
    activeId: '',
    characters,
    craters: [],
    boxes: [],
    gauges: { 1: 0, 2: 0 },
    mission: mission && { ...mission, level: 1, turns: 0, turnsLeft: 0 },
  };
  if (setup.isSuper) state.isSuper = true;
  if (setup.friendships?.length) state.friendships = setup.friendships;
  if (Object.keys(setup.soulBonuses ?? {}).length > 0) state.soulBonuses = setup.soulBonuses;
  for (const character of characters) character.stamina = getTurnStamina(character);
  if (hasCaptains(mode)) chooseCaptains(state, setup.volunteers ?? []);
  const firstTeam: TTeam = drawRandom(state) < 0.5 ? 1 : 2;
  const first = characters.find(({ team }) => team === firstTeam) ?? characters[0];
  if (!first) throw new Error('A match needs players');
  state.activeId = first.id;
  chargeForTurn(first);
  state.wind = drawWind(state);
  if (state.mission) startLevel(state, terrain);
  leanOnGround(state, terrain);
  addFirstBoxes(state);
  return state;
};
