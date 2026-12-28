import {
  collectQuads,
  multiply,
  type TBonePose,
  type TMatrix,
  type TPoseNode,
  type TQuad,
  type TSceneNode,
  type TSway,
  trackMatrix,
  translation,
} from './drawing';

/** What the original numbers its pieces of clothing by. A costume fills several of these. */
export const PART = {
  head: 10,
  hair: 11,
  hat: 12,
  eye: 13,
  glasses: 14,
  mouth: 15,
  ear: 16,
  face: 17,
  clothes: 18,
  back: 21,
  costume: 22,
  /** Not the original's number: weapons have none among the clothes. */
  weapon: 0,
} as const;

/** Something to wear or to hold: what to draw for each pose or face it knows. */
export type TOutfitPart = {
  type: number;
  poses: Partial<Record<number, TPoseNode[]>>;
  /** So that the head follows the neck. */
  sways?: TSway[];
  /** Those of its pictures that can be had in other colors, and the dyes they have. */
  colors?: { textures: string[]; dyes: number[] };
};

/** What something costs for some days, or for good without `days`. */
export type TTerm = { days?: number; price: number; isSilver?: boolean; rubies?: number };

/** Something the shop may have. */
export type TGoods = {
  id: number;
  name: string;
  /** The level it takes to buy it. */
  level: number;
  /** For good. Undefined when it is not for sale. */
  price?: number | undefined;
  /** Whether the price is in silver, the BAC of the original, and not in gold. */
  isSilver?: boolean;
  badge?: 'new' | 'hot';
  /** How many Bordeaux rubies come with it: the original's thanks for what costs cash. */
  rubies?: number;
  /** For a while only, the shortest first. */
  terms?: TTerm[];
  /** What the original says of it. */
  about?: string;
};

/** All the ways to buy something: the shortest first, and for good last. */
export const getTerms = ({ terms = [], price, isSilver, rubies }: TGoods): TTerm[] =>
  price === undefined
    ? []
    : [...terms, { price, ...(isSilver && { isSilver }), ...(rubies && { rubies }) }];

/** 1 for men and 2 for women. */
export type TSex = 1 | 2;

/** An entry of the wardrobe. */
export type TOutfit = TGoods & {
  /** One of `PART`. */
  type: number;
  /** 0 for everyone. */
  sex: 0 | TSex;
  /** What it covers: more than its own type for a costume. */
  types: number[];
  /** The colors it comes in, up to three; see `TDye`. */
  dyes?: number[];
};

export type TPose = {
  pose: number;
  face: number;
  start: number;
  frames: number;
  frameDuration: number;
};

const STAND_POSE = 0;
const LIE_POSE = 4;
/** What only clothes have pictures for, the skeleton standing: see `getMoves`. */
const MOVE_POSES = [1, 2, 3];
/** Arms up, and down on the hands. */
const WIN_POSE = 25;
const LOSE_POSE = 26;
const CALM_FACE = 15;

const pose = (id: number, frames: number, frameDuration: number, rest: Partial<TPose> = {}) => ({
  pose: id,
  face: CALM_FACE,
  start: 0,
  frames,
  frameDuration,
  ...rest,
});

/** How a character stands, by its mood: calm, after a match, or with one of the original's faces. */
export const STANDS = {
  calm: pose(STAND_POSE, 24, 100, { start: 3000 }),
  happy: pose(WIN_POSE, 24, 100, { face: 20 }),
  sad: pose(LOSE_POSE, 24, 100, { face: 21 }),
  smile: pose(STAND_POSE, 24, 100, { face: 20 }),
  tears: pose(STAND_POSE, 24, 100, { face: 21 }),
  love: pose(STAND_POSE, 24, 100, { face: 22 }),
  shock: pose(STAND_POSE, 24, 100, { face: 23 }),
};

const TRACKS = ['frames', 'move', 'turn', 'alpha', 'scale'] as const;
const getDuration = (node: TSceneNode): number =>
  Math.max(
    0,
    ...TRACKS.map((track) => node[track]?.duration ?? 0),
    ...node.children.map(getDuration),
  );

/** What someone does now and then while standing: each outfit has moves of its own. */
export const getMoves = (parts: readonly TOutfitPart[]): TPose[] => {
  const clothes = parts.find(({ type }) => type === PART.clothes);
  return MOVE_POSES.flatMap((id) => {
    const nodes = clothes?.poses[id];
    if (!nodes) return [];
    const duration = Math.max(...nodes.map(({ node }) => getDuration(node)));
    return duration > 0 ? [pose(id, 1, duration)] : [];
  });
};

/** Characters lie on the ground in a match, and rise to shoot. */
export const ANIMATIONS = {
  idle: pose(LIE_POSE, 24, 100, { start: 3000 }),
  walk: pose(5, 8, 50),
  charge: pose(27, 3, 50),
  laugh: pose(LIE_POSE, 8, 100, { face: 20 }),
  hurt: pose(29, 8, 50, { face: 23 }),
  dead: pose(31, 12, 80, { face: 21 }),
};

/** How weapons are fired: the poses for a shot, one more, a special one, and getting ready for it. */
const SHOT_POSES = {
  gun: { shoot: 9, again: 11, 'shoot-special': 11, special: 39 },
  bow: { shoot: 12, again: 14, 'shoot-special': 14, special: 40 },
  throw: { shoot: 6, again: 7, 'shoot-special': 8, special: 38 },
};
/** Clothes lack some poses, which look the same from the neck down as another. */
const SAME_CLOTHES: Partial<Record<number, number>> = { 7: 6, 10: 9, 11: 9, 13: 12, 39: 9 };

export const getShotAnimations = ({ poses }: TOutfitPart) => {
  const kind = poses[SHOT_POSES.gun.special] ? 'gun' : 'bow';
  const ids = SHOT_POSES[poses[SHOT_POSES[kind].special] ? kind : 'throw'];
  return {
    shoot: pose(ids.shoot, 28, 50),
    again: pose(ids.again, 28, 50),
    'shoot-special': pose(ids['shoot-special'], 28, 50),
    special: pose(ids.special, 25, 100),
  };
};

/** Hair comes twice: as it is, and pressed down by a hat. */
const HAIR_IN_HAT = new Set([10, 11, 12]);
const FREE_HAIR = new Set([7, 8, 9]);
/** Where hats that cover the head are; pins and ribbons are elsewhere. */
const HAT_SLOT = 13;

/**
 * How far back the pieces of the head are, by slot: what nearly all of the original's files say.
 * The others say 0, or 1 or 2 off it, and would cover the face and the hat.
 */
const SLOT_DEPTHS: Partial<Record<number, number>> = {
  7: 150,
  8: 360,
  10: 150,
  11: 360,
  13: 140,
  14: 135,
  15: 180,
  16: 120,
  17: 175,
  18: 160,
};
const MAX_DEPTH_OFFSET = 2;
const getBaseDepth = ({ slot, node }: TPoseNode): number =>
  Math.abs(node.depth) <= MAX_DEPTH_OFFSET ? (SLOT_DEPTHS[slot] ?? 0) : 0;

/** The client draws characters facing left, with the ground at the origin. */
const FACING_RIGHT: TMatrix = [-1, 0, 0, 1, 0, 0];

/**
 * What a character shows at a time, the furthest first, facing right with its feet at the origin.
 * What has no picture for the pose, like a face during a move, goes on by `restTime`.
 */
export const collectCharacter = (
  parts: readonly TOutfitPart[],
  bones: readonly TBonePose[][],
  { pose: id, face }: Pick<TPose, 'pose' | 'face'>,
  time: number,
  restTime = time,
): TQuad[] => {
  const hasHat = parts.some(
    ({ type, poses }) =>
      type === PART.hat && Object.values(poses).some((nodes) => nodes?.some(isOnHead)),
  );
  const hidden = hasHat ? FREE_HAIR : HAIR_IN_HAT;
  const placeBone = (bone: number): TMatrix | undefined => {
    const place = bones[bone]?.[id];
    if (!place) return undefined;
    const sways = parts.flatMap((part) => part.sways ?? []);
    return [place, ...sways.filter((sway) => sway.bone === bone && [id, face].includes(sway.pose))]
      .map((step) => multiply(translation(step.x, step.y), trackMatrix(step, time)))
      .reduce(multiply);
  };
  const places = bones.map((_, bone) => placeBone(bone));
  const plain = id === STAND_POSE || MOVE_POSES.includes(id) ? STAND_POSE : LIE_POSE;
  return parts
    .flatMap(({ type, poses }) => {
      // Something without the pose keeps the plain one of its kind: standing or lying, any pose, or a face.
      const usual = poses[plain];
      const own = poses[id] ?? poses[SAME_CLOTHES[id] ?? id];
      // Without one for the pose, the weapon is still on the back.
      const nodes =
        type === PART.weapon
          ? (poses[id] ?? usual)
          : (own ?? poses[face] ?? usual ?? poses[STAND_POSE] ?? poses[CALM_FACE]);
      const at = nodes === poses[id] ? time : restTime;
      return (nodes ?? [])
        .filter(({ slot }) => type !== PART.hair || !hidden.has(slot))
        .flatMap((piece) => {
          const place = places[piece.bone];
          if (!place) return [];
          const base = getBaseDepth(piece);
          return collectQuads(piece.node, at, true, multiply(FACING_RIGHT, place)).map((quad) => ({
            ...quad,
            depth: quad.depth + base,
          }));
        });
    })
    .sort((one, other) => other.depth - one.depth);
};
const isOnHead = ({ slot }: TPoseNode): boolean => slot === HAT_SLOT;

/** Clothes over the ones they replace: a costume takes the place of all its pieces. */
export const dress = (layers: readonly TOutfitPart[][]): TOutfitPart[] => {
  const worn = new Map<number, TOutfitPart>();
  for (const part of layers.flat()) worn.set(part.type, part);
  return [...worn.values()];
};
