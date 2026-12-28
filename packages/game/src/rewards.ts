import { ABILITY, getJewelryPay, sumAbility, type TAbility } from './equipment';
import type { TCharacter, TMatchState } from './match';
import type { TDifficulty } from './missions';
import { SOUL_BONUS } from './social';

/*
 * What a match pays. Between teams it is worked out from a result screen of the server the user plays
 * on (`refs/original-result.png`), whose eight rows it gives exactly, and from what its team announced
 * on 2026-11-30. The numbers of a mission are those of the community's public server.
 */
const EXP_PER_LEVEL = 10.8;
/** In `EXP_PER_LEVEL`. */
const WIN = 12;
/**
 * A loss by level, as announced: above 90, 80 and 70 it takes 50, 30 and 20 % of a basic 20, and pays
 * 50 % up to there. The picture has someone of 80 who loses 20 %.
 */
const LOSSES = [
  { above: 90, share: -10 },
  { above: 80, share: -6 },
  { above: 70, share: -4 },
  { above: 0, share: 10 },
];
/**
 * More players pay more, as announced without numbers. All of it for the eight of the picture; for two,
 * the user won about 3000 at level 35, which is .55 with the medal for damage. In between is a guess.
 */
const getCrowdShare = (players: number): number => Math.min(1, 0.4 + 0.075 * players);
/** From here on scarecrows teach nothing, as announced. */
const MISSION_MAX_LEVEL = 70;
/**
 * What each medal adds. Only these are known: WIN + kills = 14, WIN + assists = 25, and all of them
 * = 29. How the 4 of damage and kills are shared is a guess.
 */
const PER_MEDAL = { damage: 2, kills: 2, assists: 13 };
const GOLD = { win: 400, loss: 200 };
/** For each friend who saw the end in the same team, by the community's public server. */
const PER_FRIEND: TReward = { exp: 10, gold: 30 };
const MISSION_EXP: Record<TDifficulty, number> = { easy: 40, normal: 50, hard: 60 };
const MISSION_LOST_SHARE = 0.25;
const MISSION_GOLD_PER_EXP = 1.5;

/** How much gold one silver is, both ways of paying the same: the user's rule. */
export const GOLD_PER_SILVER = 10;

export type TReward = { exp: number; gold: number };

/** The scores the original has a medal for. */
export const MEDALS = ['damage', 'kills', 'assists'] as const;
/** The original's text gives the one for kills from two on, to as many as have them. */
const MIN_KILLS = 2;
/**
 * The others are for who did the most of both teams, by the original's text, and for all who are even,
 * by its result screen. A mission has none, and who left does not count.
 */
export const hasMedal = (
  { mission, characters }: TMatchState,
  { score, ghost }: TCharacter,
  medal: (typeof MEDALS)[number],
): boolean => {
  if (mission || ghost === null) return false;
  if (medal === 'kills') return score.kills >= MIN_KILLS;
  const most = Math.max(
    ...characters.map((other) => (other.ghost === null ? 0 : other.score[medal])),
  );
  return score[medal] > 0 && score[medal] >= most;
};

/**
 * Against farming, as announced: nothing for whoever left, killed themselves or did too little. How
 * little is not known; the picture has someone paid for 5 damage.
 */
const canEarnExp = ({ ghost, isSuicide, score }: TCharacter): boolean =>
  ghost !== null && !isSuicide && score.damage > 0;

const countFriends = (
  { friendships = [], characters }: TMatchState,
  { id, team, ghost }: TCharacter,
): number =>
  characters.filter(
    (other) =>
      ghost !== null &&
      other.team === team &&
      other.ghost !== null &&
      friendships.some((pair) => other.id !== id && pair.includes(id) && pair.includes(other.id)),
  ).length;

const SUPER_PERCENT = 10;

/** What the match itself pays, before anything is added. The cards are a share of this alone. */
export const getBasePay = (state: TMatchState, character: TCharacter): TReward => {
  const isWon = state.winner === character.team;
  const hasLeft = character.ghost === null;
  // Bots have no level, and are not paid.
  const { level = 1 } = character;
  const canEarn = canEarnExp(character);
  if (state.mission) {
    const share = isWon ? 1 : MISSION_LOST_SHARE;
    const exp = Math.floor(MISSION_EXP[state.mission.difficulty] * share);
    return {
      exp: canEarn && level < MISSION_MAX_LEVEL ? exp : 0,
      gold: hasLeft ? 0 : Math.floor(exp * MISSION_GOLD_PER_EXP),
    };
  }
  const base = isWon ? WIN : (LOSSES.find(({ above }) => level > above)?.share ?? 0);
  const forMedals = MEDALS.filter((medal) => hasMedal(state, character, medal)).reduce(
    (sum, medal) => sum + PER_MEDAL[medal],
    0,
  );
  // Medals make a loss of experience smaller, but never a gain.
  const share = base < 0 ? Math.min(0, base + forMedals) : canEarn ? base + forMedals : 0;
  return {
    exp: Math.round(level * share * EXP_PER_LEVEL * getCrowdShare(state.characters.length)),
    gold: hasLeft ? 0 : isWon ? GOLD.win : GOLD.loss,
  };
};

/** What each badge of the result screen stands for. All zeros when it was not earned. */
export const getBonuses = (
  state: TMatchState,
  character: TCharacter,
): Record<'jewelry' | 'friends', TReward> => {
  const isWon = state.winner === character.team;
  const friends = countFriends(state, character);
  const { exp, gold } = getBasePay(state, character);
  // Nothing worn makes a loss of experience larger.
  const pay = { exp: Math.max(0, exp), gold };
  return {
    jewelry: getJewelryPay(character.abilities ?? [], pay, {
      isWon,
      isAlive: character.health > 0,
      isWonAsCaptain: isWon && character.isCaptain === true,
      medals: MEDALS.filter((medal) => hasMedal(state, character, medal)).length,
      kills: state.mission ? 0 : character.score.kills,
    }),
    friends: {
      exp: canEarnExp(character) ? friends * PER_FRIEND.exp : 0,
      gold: friends * PER_FRIEND.gold,
    },
  };
};

/** The original's necklaces double the gold on a card. */
export const improveCard = (card: TReward, abilities: readonly TAbility[] = []): TReward =>
  sumAbility(abilities, ABILITY.necklace) > 0 ? { ...card, gold: card.gold * 2 } : card;

/** What a finished match pays, or takes from, someone. Whoever left can only lose. */
export const getReward = (state: TMatchState, characterId: string): TReward => {
  const character = state.characters.find(({ id }) => id === characterId);
  if (!character || !state.winner) return { exp: 0, gold: 0 };
  const pay = getBasePay(state, character);
  const { jewelry, friends } = getBonuses(state, character);
  const total = (kind: keyof TReward): number => {
    const forRoom = state.isSuper ? Math.floor((Math.max(0, pay[kind]) * SUPER_PERCENT) / 100) : 0;
    // Like all the others, it makes no loss larger, and whoever left gets none.
    const isForSoul = character.ghost !== null && state.soulBonuses?.[characterId]?.[kind];
    const forSoul = isForSoul ? Math.floor((Math.max(0, pay[kind]) * SOUL_BONUS[kind]) / 100) : 0;
    return pay[kind] + jewelry[kind] + friends[kind] + forRoom + forSoul;
  };
  return { exp: total('exp'), gold: total('gold') };
};
