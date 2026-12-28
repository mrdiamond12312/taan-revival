import type { TCharacter, TMatchEvent, TMatchState, TTerrain } from './match';
import {
  DIFFICULTY_FACTORS,
  MISSIONS,
  MONSTER_RANGE,
  MONSTERS,
  type TMissionLevel,
} from './missions';
import { fall } from './movement';
import { drawRandom } from './random';
import { findGround } from './terrain';

const HOP_LENGTH = 40;
/** Pixels between two points of a scarecrow's path. */
const PATH_STEP = 5;
const FRAMES_PER_SECOND = 60;

type TMissionState = NonNullable<TMatchState['mission']>;

const isLiving = ({ health }: TCharacter): boolean => health > 0;

const drawBetween = (state: TMatchState, min: number, max: number): number =>
  Math.round(min + drawRandom(state) * (max - min));

export const findLevel = ({
  missionId,
  level,
}: Pick<TMissionState, 'missionId' | 'level'>): TMissionLevel | undefined =>
  MISSIONS[missionId]?.levels[level - 1];

export const countKills = ({ characters }: TMatchState): number =>
  characters.filter((character) => character.monsterId && !isLiving(character)).length;

/** The column nearest to `x` with ground in it, as holes may go through the map. */
const findFooting = (terrain: TTerrain, x: number): { x: number; y: number } => {
  for (let distance = 0; distance < terrain.width; distance++) {
    for (const column of [x - distance, x + distance]) {
      const y = findGround(terrain, column, 0);
      if (y !== undefined) return { x: column, y };
    }
  }
  return { x, y: terrain.height };
};

/** Puts the scarecrows of the current level in place of those before, and gives new turns. */
export const startLevel = (state: TMatchState, terrain: TTerrain): void => {
  const { mission } = state;
  const level = mission && findLevel(mission);
  const monster = level && MONSTERS[level.monsterId];
  if (!level || !monster) throw new Error('No such level');

  const players = state.characters.filter(({ monsterId }) => !monsterId);
  const monsters = Array.from({ length: level.count }, (_, index): TCharacter => {
    const place = drawBetween(state, MONSTER_RANGE.min, MONSTER_RANGE.max);
    return {
      id: `${level.monsterId}-${index}`,
      name: monster.name,
      team: 1,
      ...findFooting(terrain, place),
      facing: place < terrain.width / 2 ? -1 : 1,
      health: monster.health,
      maxHealth: monster.health,
      stamina: 0,
      slope: 0,
      items: [],
      usedItems: [],
      weaponId: '',
      lastWind: 0,
      charge: 0,
      statuses: {},
      score: { kills: 0, damage: 0, assists: 0, shots: 0, hits: 0 },
      hurtBy: [],
      monsterId: level.monsterId,
    };
  });
  state.characters = [...players, ...monsters];
  mission.turns = Math.round(
    (level.turns + level.extraTurns * players.length) *
      DIFFICULTY_FACTORS[mission.difficulty].turns,
  );
  mission.turnsLeft = mission.turns;
};

const moveMonster = (
  state: TMatchState,
  terrain: TTerrain,
  monster: TCharacter,
  at: number,
  events: TMatchEvent[],
): void => {
  const kind = MONSTERS[monster.monsterId ?? ''];
  if (!kind || !state.mission) return;
  const factor = DIFFICULTY_FACTORS[state.mission.difficulty].moves;
  const [min, max] = kind.move;
  const wanted = monster.x + drawBetween(state, min * factor, max * factor);
  const to = Math.min(MONSTER_RANGE.max, Math.max(MONSTER_RANGE.min, wanted));
  const distance = Math.abs(to - monster.x);
  if (distance === 0) return;

  const from = monster.x;
  const steps = Math.ceil(distance / PATH_STEP);
  // A high hop is one leap, low ones are many.
  const hops = kind.hop > HOP_LENGTH ? 1 : Math.ceil(distance / HOP_LENGTH);
  let ground = monster.y;
  const path = Array.from({ length: steps + 1 }, (_, step) => {
    const progress = step / steps;
    const x = Math.round(from + (to - from) * progress);
    ground = findGround(terrain, x, 0) ?? ground;
    const hop = Math.abs(Math.sin(progress * hops * Math.PI)) * kind.hop;
    return { x, y: Math.round(ground - hop) };
  });
  monster.facing = to < from ? -1 : 1;
  monster.x = to;
  monster.y = ground;
  const duration = Math.round((distance / (kind.speed * FRAMES_PER_SECOND)) * 1000);
  events.push({ type: 'walk', at, id: monster.id, path, duration });
  fall(terrain, monster, at + duration, events);
};

/** Scarecrows never shoot: they move after a shot that hit them, and some after every shot. */
export const moveMonsters = (
  state: TMatchState,
  terrain: TTerrain,
  at: number,
  events: TMatchEvent[],
): void => {
  const level = state.mission && findLevel(state.mission);
  // Those of a finished level are about to go.
  if (!level || countKills(state) >= level.goal) return;
  const hitIds = new Set(events.flatMap((event) => (event.type === 'damage' ? event.id : [])));
  for (const monster of state.characters.filter(isLiving)) {
    const moveOn = MONSTERS[monster.monsterId ?? '']?.moveOn;
    if (moveOn === 'turn' || (moveOn === 'hit' && hitIds.has(monster.id))) {
      moveMonster(state, terrain, monster, at, events);
    }
  }
};

/** Ends the mission, or starts its next level. True when it has ended. */
export const advanceMission = (
  state: TMatchState,
  terrain: TTerrain,
  at: number,
  events: TMatchEvent[],
  hasShot: boolean,
): boolean => {
  const { mission } = state;
  const level = mission && findLevel(mission);
  if (!level) return false;
  const end = (winner: 1 | 2) => {
    state.winner = winner;
    events.push({ type: 'end', at, winner });
    return true;
  };

  const isReached = countKills(state) >= level.goal;
  const isLast = !findLevel({ ...mission, level: mission.level + 1 });
  // Won even by the shot that took the last player along.
  if (isReached && isLast) return end(2);
  if (!state.characters.some((c) => isLiving(c) && !c.monsterId)) return end(1);
  if (isReached) {
    mission.level++;
    startLevel(state, terrain);
    events.push({ type: 'level', at, level: mission.level });
    return false;
  }
  if (hasShot) mission.turnsLeft--;
  return mission.turnsLeft <= 0 && end(1);
};
