import type { TBotLevel, TBotTrait } from './bot-tastes';
import type { TChange } from './changes';
import type { TSex } from './characters';
import type { TDyes } from './dyes';
import type { TAbility } from './equipment';
import type { TMatchAction, TMatchState, TMode, TTeam } from './match';
import type { TDifficulty } from './missions';
import type { TPackedEvent } from './packing';
import type { TReward } from './rewards';
import type {
  TGuildRole,
  TLetter,
  TMedalCounts,
  TNewLetter,
  TRankingPage,
  TRankingQuery,
  TSoulBonus,
} from './social';

/** How long a player has to act before the server passes for them, unless the host chose less. */
export const TURN_DURATION = 30_000;
/** What the host can choose from, at the user's wish: the original has no such choice. */
export const TURN_TIMES = [7000, 10_000, 15_000, 20_000, TURN_DURATION] as const;
export type TTurnTime = (typeof TURN_TIMES)[number];
/**
 * For how long the time of a turn stands still while a shot is charged: as long as the gauge
 * takes, and a little for the way to the server.
 */
export const CHARGE_PAUSE = 8000;
/** How the death of a player is shown, measured in videos: near, and after a moment slowly. */
export const KILL_SCENE = { delay: 400, duration: 1650, speed: 0.1, zoom: 1.2 };
/** Time to see what an explosion did before the next turn is shown. */
export const AFTERMATH = 1200;
/** How long the camera shows each character before the first turn, and all of them at most. Guesses. */
export const INTRO = { each: 900, all: 8000 };
export const ROOM_CAPACITY = 8;
/** As a room's map: another one for each match. The original's name for its picture. */
export const RANDOM_MAP = 'allrandom';
/** How long players may ask to be captain once the host starts. */
export const CAPTAIN_TIME = 5000;
/**
 * From the last event of a match until those without a card get one of those left: in a video of
 * the original the table shows for 10 seconds and the cards for 5, after the picture of who won.
 */
export const CARD_TIME = 19_000;
/** As long as the original's messages. */
export const MAX_CHAT_LENGTH = 256;
/**
 * What a character may be called. Latin letters only, which Vietnamese ones are: other scripts have
 * letters that look the same, or like nothing.
 */
export const CHARACTER_NAME = /^[\p{Script=Latin}0-9_]{2,12}$/u;

export type TRoomPlayer = {
  id: string;
  name: string;
  team: TTeam;
  /** Its place, one of `getTeamSlots`. */
  slot: number;
  isReady: boolean;
  weaponId: string;
  /** What it wears of its own, by id. Not on bots. */
  outfit?: number[];
  /** Of its outfit. */
  dyes?: TDyes;
  /** Not on bots; see `getSex`. */
  sex?: TSex;
  /** What its clothes and jewelry add; for bots, see `getBotAbilities`. */
  abilities?: TAbility[];
  /** The name of its guild. */
  guild?: string;
  /** Not on bots, both. */
  level?: number;
  exp?: number;
  /** Only on bots, for which the server plays: how good it is. */
  botLevel?: TBotLevel;
  /** Only on bots: what it is like, which its name tells. */
  botTrait?: TBotTrait;
  /** Only on bots: whether its clothes add anything, and whether a ring makes its weapon better. */
  hasSet?: boolean;
  hasRing?: boolean;
};

export type TRoom = {
  id: string;
  name: string;
  mode: TMode;
  /** In a mission room, one of `MISSION_IDS`; in the others it may be `RANDOM_MAP`. */
  mapId: string;
  /** Matters only in a mission. */
  difficulty: TDifficulty;
  turnTime: TTurnTime;
  hostId: string;
  isPlaying: boolean;
  players: TRoomPlayer[];
  /** Places nobody may take: 0 to 3 for team 1, and 4 to 7 for team 2. */
  closedSlots: number[];
  /** While the captains are chosen: the ids of those who asked to be one. */
  volunteers?: string[];
};

/**
 * `turnEndsIn` counts from when it was sent. While someone `isLoading` nobody can act, and the time of
 * the first turn has not begun.
 */
export type TLiveMatch = {
  state: TMatchState;
  /** One more with each thing that happens. */
  version: number;
  turnEndsIn: number;
  isLoading: boolean;
  loading: TLoading;
};
/** `change` leads from the state of the version `since` to the one after the events; see `followMatch`. */
export type TMatchChange = Pick<TLiveMatch, 'version' | 'turnEndsIn' | 'isLoading'> & {
  since: number;
  change: TChange;
  events: TPackedEvent[];
};
/** Whole percents, by the id of a player. Whoever is not in it has loaded the match, as bots have. */
export type TLoading = Record<string, number>;

/** What the lobby shows of a room. */
export type TRoomSummary = Pick<TRoom, 'id' | 'name' | 'mode' | 'mapId' | 'isPlaying'> & {
  /** Their names. */
  players: string[];
  capacity: number;
};

/** Asked for by whoever looks at a room from the lobby. */
export type TRoomInfo = Pick<
  TRoom,
  | 'id'
  | 'name'
  | 'mode'
  | 'mapId'
  | 'difficulty'
  | 'turnTime'
  | 'hostId'
  | 'isPlaying'
  | 'closedSlots'
> & {
  players: Pick<
    TRoomPlayer,
    'id' | 'name' | 'team' | 'slot' | 'isReady' | 'sex' | 'level' | 'botLevel'
  >[];
};

/** Only the host may change anything but its own team, readiness and weapon. */
export type TRoomUpdate = {
  team?: TTeam;
  isReady?: boolean;
  /** One of `WEAPON_CHOICES`. */
  weaponId?: string;
  mapId?: string;
  /** Between the modes of team against team. */
  mode?: TMode;
  difficulty?: TDifficulty;
  turnTime?: TTurnTime;
  /** In this empty place, outside missions. */
  addBot?: number;
  /** What a bot is like from now on. */
  setBot?: {
    id: string;
    level?: TBotLevel;
    trait?: TBotTrait;
    weaponId?: string;
    hasSet?: boolean;
    hasRing?: boolean;
  };
  /** Closes an empty place, or opens it again. */
  toggleSlot?: number;
  /** The id of a bot or a player to send away. */
  kick?: string;
  /** Asks to be the captain of one's team, or no longer, while there are `volunteers`. */
  isVolunteer?: boolean;
};
export type TRoomCreation = { name: string; mapId: string; mode: TMode };

const TEAM_CAPACITY = ROOM_CAPACITY / 2;

/** The places of a team. */
export const getTeamSlots = (team: TTeam): number[] =>
  Array.from({ length: TEAM_CAPACITY }, (_, index) => index + (team - 1) * TEAM_CAPACITY);

/** Where a team can take someone. */
export const getFreeSlots = (
  { mode, players, closedSlots }: Pick<TRoom, 'mode' | 'players' | 'closedSlots'>,
  team: TTeam,
): number[] => {
  // Scarecrows need that half of the room.
  if (mode === 'mission' && team === 1) return [];
  const taken = [...closedSlots, ...players.map(({ slot }) => slot)];
  return getTeamSlots(team).filter((slot) => !taken.includes(slot));
};

export const getRoomCapacity = (room: TRoom): number =>
  room.players.length + getFreeSlots(room, 1).length + getFreeSlots(room, 2).length;

export type TReply<T = null> = { ok: true; data: T } | { ok: false; reason: string };
type TAcknowledge<T = null> = (reply: TReply<T>) => void;

/** Turned over by a player, with what it paid. */
export type TResultCard = TReward & { card: number; playerId: string; name: string };
/** `endsIn` counts from when it was sent. */
export type TResultCards = { endsIn: number; cards: TResultCard[] };

/** Someone in the lobby, not in a room. */
export type TLobbyPlayer = { id: string; name: string; level: number; sex: TSex };

/** `roomId` is null in the lobby. */
export type TChatMessage = {
  roomId: string | null;
  name: string;
  text: string;
  /** Only in a whisper: whom it is for. It reaches them, and who sent it, wherever they are. */
  to?: string;
  /** To everyone of the sender's guild, wherever they are. */
  isGuild?: boolean;
};

/** Friends and requests of one player together. A guess: the original has a limit too. */
export const MAX_FRIENDS = 100;
export type TFriend = TLobbyPlayer & { place: 'offline' | 'lobby' | 'room' | 'match' };
/** `requests` are from those who wait for an answer of this player. */
export type TFriends = { friends: TFriend[]; requests: TLobbyPlayer[] };

/** What anyone may know about a player: also what they wear, by id. */
export type TPlayerInfo = {
  id: string;
  name: string;
  sex: TSex;
  exp: number;
  outfit: number[];
  dyes: TDyes;
  jewelry: { id: number; itemId: number; abilities: TAbility[]; isWorn: boolean }[];
  place: TFriend['place'];
  medals: TMedalCounts;
  /** Null without one, both. */
  guild: string | null;
  rank: number | null;
};

/** `total` and `week` are the points the two got together, `since` is ISO 8601. */
export type TSoulMate = TFriend & { since: string; total: number; week: number };
/** `points` are what this player has. */
export type TSoulMates = { mates: TSoulMate[]; points: number; bonus: TSoulBonus };

export type TGuildMember = TFriend & { role: TGuildRole };
/** Members are sorted by role, then by name. */
export type TGuild = {
  name: string;
  notice: string;
  points: number;
  /** Among all guilds, by points. */
  rank: number;
  members: TGuildMember[];
};
/** To be a soul mate, or to join a guild, from who `id` is. */
export type TProposal = { id: string; from: string } & (
  { kind: 'mate' } | { kind: 'guild'; guild: string }
);

/** Into a room, from someone who is in it. */
export type TInvitation = { roomId: string; roomName: string; from: string };

/** Sent by the browser over Socket.IO, on the session cookie. Every message is acknowledged. */
export type TClientMessages = {
  'room:list': (acknowledge: TAcknowledge<TRoomSummary[]>) => void;
  'room:info': (body: { roomId: string }, acknowledge: TAcknowledge<TRoomInfo>) => void;
  'room:create': (body: TRoomCreation, acknowledge: TAcknowledge<TRoom>) => void;
  'room:join': (body: { roomId: string }, acknowledge: TAcknowledge<TRoom>) => void;
  'room:leave': (acknowledge: TAcknowledge) => void;
  'room:update': (body: TRoomUpdate, acknowledge: TAcknowledge<TRoom>) => void;
  /** The host only, once everyone else is ready and, outside a mission, both teams have someone. */
  'room:start': (acknowledge: TAcknowledge) => void;
  /** Turns over one of `RESULT_CARDS`, counted from 0, after the match. */
  'match:card': (card: number, acknowledge: TAcknowledge) => void;
  /** How much of it is there, in whole percents. */
  'match:progress': (percent: number, acknowledge: TAcknowledge) => void;
  /** This player has everything the match needs. It begins, with `match:events`, once all have. */
  'match:loaded': (acknowledge: TAcknowledge) => void;
  'match:action': (body: TMatchAction, acknowledge: TAcknowledge) => void;
  /** The active player begins to charge a shot, or lets go without one. */
  'match:charge': (isCharging: boolean, acknowledge: TAcknowledge) => void;
  /** To everyone in the same room or match, or in the lobby. The sender gets it back too. */
  'chat:send': (text: string, acknowledge: TAcknowledge) => void;
  /** To one player, by name. The sender gets it back too. */
  'chat:whisper': (body: { to: string; text: string }, acknowledge: TAcknowledge) => void;
  'friend:list': (acknowledge: TAcknowledge<TFriends>) => void;
  /** Asks someone, by name, or accepts when they asked first. */
  'friend:add': (name: string, acknowledge: TAcknowledge<'asked' | 'accepted'>) => void;
  /** Ends a friendship or refuses a request, by the id of the other. */
  'friend:remove': (id: string, acknowledge: TAcknowledge) => void;
  'player:info': (id: string, acknowledge: TAcknowledge<TPlayerInfo>) => void;
  /** Asks someone in the lobby, by id, into the room of the sender. */
  'room:invite': (id: string, acknowledge: TAcknowledge) => void;
  /** Refused when nobody is found. */
  'ranking:page': (query: TRankingQuery, acknowledge: TAcknowledge<TRankingPage>) => void;
  /** The newest first. */
  'mail:list': (acknowledge: TAcknowledge<TLetter[]>) => void;
  'mail:send': (letter: TNewLetter, acknowledge: TAcknowledge) => void;
  'mail:read': (id: number, acknowledge: TAcknowledge) => void;
  'mail:delete': (id: number, acknowledge: TAcknowledge) => void;
  'mate:list': (acknowledge: TAcknowledge<TSoulMates>) => void;
  /** Asks someone who is in the game now, by name. */
  'mate:invite': (name: string, acknowledge: TAcknowledge) => void;
  'mate:remove': (id: string, acknowledge: TAcknowledge) => void;
  /** What to use soul points for, from the next match on. */
  'mate:bonus': (bonus: TSoulBonus, acknowledge: TAcknowledge) => void;
  /** Null for someone without a guild. */
  'guild:get': (acknowledge: TAcknowledge<TGuild | null>) => void;
  'guild:create': (name: string, acknowledge: TAcknowledge) => void;
  /** Asks someone who is in the game now, by name. The master or a vice only. */
  'guild:invite': (name: string, acknowledge: TAcknowledge) => void;
  'guild:notice': (text: string, acknowledge: TAcknowledge) => void;
  /** The master only. Whoever makes another one the master is a member from then on. */
  'guild:role': (body: { id: string; role: TGuildRole }, acknowledge: TAcknowledge) => void;
  /** Sends someone away, or leaves with the own id. */
  'guild:remove': (id: string, acknowledge: TAcknowledge) => void;
  'chat:guild': (text: string, acknowledge: TAcknowledge) => void;
  /** To the last proposal of this kind from this player. */
  'proposal:answer': (
    body: { kind: TProposal['kind']; id: string; isAccepted: boolean },
    acknowledge: TAcknowledge,
  ) => void;
  /** The room and match this player is in, for a page that was reloaded. */
  'session:resume': (
    acknowledge: TAcknowledge<{ room: TRoom | null; match: TLiveMatch | null }>,
  ) => void;
};

export type TServerMessages = {
  /** To whoever comes to the lobby. */
  'room:list': (rooms: TRoomSummary[]) => void;
  /** To everyone in the lobby, whenever a room there looks different. Without `room` it is gone. */
  'room:listed': (change: { id: string; room?: TRoomSummary }) => void;
  /** Who is in the lobby, to whoever connects. */
  'lobby:players': (players: TLobbyPlayer[]) => void;
  /** To everyone, as those in rooms invite from it, whenever someone comes to the lobby or goes. */
  'lobby:joined': (player: TLobbyPlayer) => void;
  'lobby:left': (id: string) => void;
  /** To everyone in the room. */
  'room:changed': (room: TRoom) => void;
  /** To whom the host sent away. */
  'room:kicked': () => void;
  'room:invited': (invitation: TInvitation) => void;
  /** Something was bought for this player. */
  'gift:received': (gift: { from: string; item: string }) => void;
  'chat:message': (message: TChatMessage) => void;
  /** To both whenever they ask, accept or part: `friend:list` has changed. */
  'friend:changed': () => void;
  /** `mail:list` has a new letter. */
  'mail:received': (letter: { from: string }) => void;
  'proposal:received': (proposal: TProposal) => void;
  /** Someone said no. */
  'proposal:refused': (answer: { name: string }) => void;
  /** `mate:list` or `guild:get` has changed. */
  'mate:changed': () => void;
  'guild:changed': () => void;
  /** To a player whom a match has paid: all they have now. */
  'profile:changed': (progress: { exp: number; gold: number }) => void;
  'match:started': (match: TLiveMatch) => void;
  /** Whenever someone has loaded more of the match: how much, or null for all. */
  'match:progress': (progress: { id: string; percent: number | null }) => void;
  /** The time of this turn stands still, or goes on. `turnEndsIn` is what is left of it. */
  'match:clock': (clock: { turn: number; turnEndsIn: number; isStopped: boolean }) => void;
  /** The cards after a match, whenever another one is turned over. */
  'match:cards': (cards: TResultCards) => void;
  'match:events': (body: TMatchChange) => void;
};
