import type { TSex } from './characters';
import type { TDyes } from './dyes';
import type { TAbility } from './equipment';
import type { TDifficulty } from './missions';
import type { TSoulBonus } from './social';

/*
 * The contract between the client, the server and the rules. Positions are map pixels, y grows
 * downwards, and a character stands at its feet. Times are milliseconds from the action's start.
 */

export type TTeam = 1 | 2;

/**
 * With items, without them, the same two with a captain for each team, or against scarecrows. All
 * but the last are team against team. The database has room for ten letters.
 */
export const MODES = ['item', 'notem', 'captain', 'cap-notem', 'mission'] as const;
export type TMode = (typeof MODES)[number];
/** Without them, boxes fill a gauge of the team instead. */
export const hasItems = (mode: TMode): boolean => mode !== 'notem' && mode !== 'cap-notem';
export const hasCaptains = (mode: TMode): boolean => mode === 'captain' || mode === 'cap-notem';

/** One byte per map pixel, row by row; see `TERRAIN`. */
export type TTerrain = { width: number; height: number; cells: Uint8Array };

/**
 * What hits leave behind. `freeze` slows, `root` stops; `boost` is what whoever did that to
 * someone gets out of it.
 */
export type TStatus = 'poison' | 'stun' | 'freeze' | 'root' | 'boost';

export type TCharacter = {
  id: string;
  name: string;
  team: TTeam;
  x: number;
  y: number;
  /** -1 looks left, 1 looks right. */
  facing: -1 | 1;
  /** Degrees the ground rises to the right. The body leans on it, and the weapon turns with it. */
  slope: number;
  /** 0 when out of the match. */
  health: number;
  maxHealth: number;
  /** Walking pixels left this turn. */
  stamina: number;
  /** Names of `ITEM_IDS` by slot, up to `getItemSlots`. A used one leaves its slot empty. */
  items: (string | null)[];
  /** What this turn's shot fires with: used items, or without items what the team's gauge gives. */
  usedItems: string[];
  weaponId: string;
  /** What it wears of its own, by id; see `pickOutfit`. */
  outfit?: number[];
  dyes?: TDyes;
  /** Not on bots; see `getSex`. */
  sex?: TSex;
  /** Of the player when the match began, for the badge at its name and the pay. Not on bots. */
  level?: number;
  exp?: number;
  /** What its clothes and jewelry add. */
  abilities?: TAbility[];
  /** In how many turns someone hit it, for those abilities. */
  timesHit?: number;
  /** The wind of its own last turn. */
  lastWind: number;
  /** 0 to `MAX_CHARGE`, when a special shot is ready. */
  charge: number;
  /** With how many turns each still lasts; see `statuses.ts`. */
  statuses: Partial<Record<TStatus, number>>;
  /** How many shots its poison is from; see `getPoisonStacks`. */
  poisonStacks?: number;
  /**
   * For the result of the match. An assist is for hurting someone another one defeats, and a hit is
   * a shot that hurts an enemy, however many missiles it has.
   */
  score: { kills: number; damage: number; assists: number; shots: number; hits: number };
  /** The enemies that hurt this one, who share in the kill. */
  hurtBy: string[];
  /** Fires everything twice, and gets items from its team; see `hasCaptains`. */
  isCaptain?: boolean;
  /**
   * Once a player's character is dead, where its ghost is and where it was sent. Null when the
   * player has left. A ghost keeps its items and catches more. `energy` is how many pixels it can
   * still fly, up to `getGhostEnergy`.
   */
  ghost?: { x: number; y: number; energy: number; target?: { x: number; y: number } } | null;
  /** Walked to its own death, which earns no experience. */
  isSuicide?: boolean;
  /** Only on scarecrows; see `MONSTERS`. */
  monsterId?: string;
};

/** An ellipse, or another `shape` in it. All in whole pixels. */
export type TCrater = {
  /** Whose hole it looks like: a weapon, one of its `TLaunch.crater`s or of `NUKES`,
   * with `-special` after a special shot. */
  art: string;
  /** Where the missile hit. */
  x: number;
  y: number;
  radiusX: number;
  radiusY: number;
  /** How far the middle of the hole is above the hit, which keeps holes shallow. */
  lift: number;
  /** How soon its damage falls off around the middle, from 0 to 1; see `getCloseness`. */
  fade: number;
  shape?: 'bubbles' | 'hexagon';
  /** How much larger it is than the picture of it. */
  scale?: number;
};

/** A present in the air, for whoever's missile touches it. */
export type TItemBox = { id: number; x: number; y: number };

export type TMatchState = {
  mode: TMode;
  mapId: string;
  /** Moves on with every random draw, so a match replays the same from its first state. */
  seed: number;
  turn: number;
  /** -`MAX_WIND` (hard left) to `MAX_WIND` (hard right). */
  wind: number;
  activeId: string;
  characters: TCharacter[];
  /** Every hole so far, so that someone who reconnects can rebuild the terrain. */
  craters: TCrater[];
  boxes: TItemBox[];
  /** 0 to `MAX_GAUGE`. They only ever grow, and only in the mode without items. */
  gauges: Record<TTeam, number>;
  /** Players are team 2, scarecrows team 1. `level` starts at 1. */
  mission?: {
    missionId: string;
    difficulty: TDifficulty;
    level: number;
    /** Of this level, in all. */
    turns: number;
    turnsLeft: number;
  };
  /** Pays everyone a tenth more, as its host wears a necklace for that. */
  isSuper?: boolean;
  /** The ids of any two players who were friends when it began. */
  friendships?: [string, string][];
  /** What those who pay for it with soul points get, by id. */
  soulBonuses?: Record<string, TSoulBonus>;
  /** Absent while the match runs; `draw` when nobody is left. */
  winner?: TTeam | 'draw';
};

export type TMatchAction =
  /** Without any distance it only turns around. */
  | { type: 'move'; direction: -1 | 1; distance: number }
  /**
   * Angle in degrees, 0 to the right, 90 straight up, 180 to the left, as far as the weapon and
   * the ground allow; see `getElevations`. Power from 0 to 1.
   */
  | {
      type: 'shoot';
      facing: TCharacter['facing'];
      angle: number;
      power: number;
    }
  /** Pays with a full `charge` to make the shot of this turn the special one. No way back either. */
  | { type: 'special' }
  /** Uses up the item in a slot, for the shot of this turn. There is no way back. */
  | { type: 'use'; slot: number }
  /** Throws away the item in a slot. */
  | { type: 'drop'; slot: number }
  /** Sends one's own ghost somewhere on the map; see `applyGhostAction`. */
  | { type: 'haunt'; x: number; y: number }
  | { type: 'pass' };

/** What to play back, in order of `at`. */
export type TMatchEvent =
  /** Before the first turn: the camera goes from one to the next, for as long each. */
  | { type: 'intro'; at: number; ids: string[]; duration: number }
  | { type: 'walk'; at: number; id: string; path: { x: number; y: number }[]; duration: number }
  | {
      type: 'missile';
      at: number;
      missile: number;
      /** Or the `art` of a `TLaunch.crater`, or of its `getPowerId`, or one of `NUKES`. */
      weaponId: string;
      isSpecial: boolean;
      /** The strongest of the used items for more damage, which adds its own trail. */
      boostId?: string;
      /** So many milliseconds into its flight its hits begin to hurt more: a boomerang has turned. */
      bonusAt?: number;
      /**
       * It is steered by a signal that is lost so many milliseconds into its flight, and starts to fall at
       * `fallsAt`. Those of a bundle fly as one, which is the first of them.
       */
      signal?: { lostAt: number; fallsAt: number; isFirst: boolean };
      /** So many milliseconds into its flight it bounces off the ground. */
      bouncesAt?: number[];
      path: { x: number; y: number }[];
      duration: number;
    }
  | { type: 'use'; at: number; id: string; itemId: string }
  /** Someone raises the weapon and fires after `duration`: the first time or once more. */
  | {
      type: 'shoot';
      at: number;
      id: string;
      facing: TCharacter['facing'];
      kind: 'first' | 'again' | 'special';
      /** What it fires, as in `missile`. */
      weaponId: string;
      isSpecial: boolean;
      duration: number;
    }
  /** Announces a special shot, which waits for `duration`. */
  | {
      type: 'special';
      at: number;
      id: string;
      weaponId: string;
      facing: TCharacter['facing'];
      duration: number;
    }
  | { type: 'explode'; at: number; missile: number; crater: TCrater }
  /** Without an item when the slots are full, or the mode has none. */
  | { type: 'catch'; at: number; boxId: number; id: string; itemId?: string }
  /** A ghost flies on. */
  | { type: 'haunt'; at: number; id: string; path: { x: number; y: number }[]; duration: number }
  | { type: 'level'; at: number; level: number }
  | {
      type: 'damage';
      at: number;
      id: string;
      amount: number;
      health: number;
      /** By a missile past its `bonusAt`. */
      isBonus?: true;
    }
  | { type: 'fall'; at: number; id: string; x: number; y: number; duration: number }
  | { type: 'death'; at: number; id: string }
  | { type: 'turn'; at: number; activeId: string; wind: number }
  | { type: 'end'; at: number; winner: TTeam | 'draw' };

/** `weaponId` is one of `WEAPON_CHOICES`. */
export type TMatchPlayer = {
  id: string;
  name: string;
  team: TTeam;
  weaponId: string;
  outfit?: number[];
  dyes?: TDyes;
  sex?: TSex;
  level?: number;
  exp?: number;
  abilities?: TAbility[];
};

export type TMatchSetup = {
  mode: TMode;
  /** Needed in a mission. */
  mission?: { missionId: string; difficulty: TDifficulty };
  mapId: string;
  seed: number;
  terrain: TTerrain;
  spawns: { x: number; y: number; team: number }[];
  players: TMatchPlayer[];
  /** Ids of those who asked to be their team's captain. */
  volunteers?: string[];
  /** These are as in `TMatchState`. */
  isSuper?: boolean;
  friendships?: [string, string][];
  soulBonuses?: Record<string, TSoulBonus>;
};

export type TActionResult =
  { ok: true; state: TMatchState; events: TMatchEvent[] } | { ok: false; reason: string };
