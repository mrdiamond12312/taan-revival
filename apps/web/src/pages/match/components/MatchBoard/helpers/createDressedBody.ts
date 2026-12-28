import {
  ANIMATIONS,
  collectCharacter,
  getShotAnimations,
  PART,
  STANDS,
  type TOutfitPart,
  type TPose,
} from '@taan/game';
import { ColorMatrixFilter, Container, Matrix, Rectangle, Sprite, Texture } from 'pixi.js';

import type { TLook } from '@/game/outfit';
import type { TDressedArt } from '@/pages/match/components/MatchBoard/helpers/loadArt';
import type { TAnimationName } from '@/services/art/api-services';

/** Of the pictures' pieces: everyone who wears the same shares them. */
const cuts = new WeakMap<Texture, Map<string, Texture>>();
const cut = (texture: Texture, [u0 = 0, v0 = 0, u1 = 1, v1 = 1]: readonly number[]): Texture => {
  const known = cuts.get(texture) ?? new Map<string, Texture>();
  cuts.set(texture, known);
  const key = [u0, v0, u1, v1].join();
  const existing = known.get(key);
  if (existing) return existing;
  const { source, width, height } = texture;
  const [left, right] = [u0, u1].map((u) => Math.round(u * width)).sort((a, b) => a - b);
  const [top, bottom] = [v0, v1].map((v) => Math.round(v * height)).sort((a, b) => a - b);
  const frame = new Rectangle(
    left,
    top,
    Math.max(1, (right ?? 0) - (left ?? 0)),
    Math.max(1, (bottom ?? 0) - (top ?? 0)),
  );
  const piece = new Texture({ source, frame });
  known.set(key, piece);
  return piece;
};

/** Shows a look at a time in `root`, which keeps its sprites from one frame to the next. */
const draw = (root: Container, look: TLook<Texture>, pose: TPose, time: number): void => {
  let used = 0;
  for (const quad of collectCharacter(look.parts, look.bones, pose, time)) {
    const texture = look.textures.get(quad.texture);
    if (!texture) continue;
    const sprite = root.children[used] ?? root.addChild(new Sprite());
    if (!(sprite instanceof Sprite)) continue;
    used++;
    const [left = 0, top = 0, right = 0, bottom = 0] = quad.rect;
    const [u0 = 0, v0 = 0, u1 = 1, v1 = 1] = quad.uv;
    sprite.texture = cut(texture, quad.uv);
    const isMirroredX = u1 < u0;
    const isMirroredY = v1 < v0;
    const scaleX = ((isMirroredX ? -1 : 1) * (right - left)) / sprite.texture.width;
    const scaleY = ((isMirroredY ? -1 : 1) * (bottom - top)) / sprite.texture.height;
    const [a, b, c, d, x, y] = quad.matrix;
    const startX = isMirroredX ? right : left;
    const startY = isMirroredY ? bottom : top;
    sprite.setFromMatrix(
      new Matrix(
        a * scaleX,
        b * scaleX,
        c * scaleY,
        d * scaleY,
        a * startX + c * startY + x,
        b * startX + d * startY + y,
      ),
    );
    sprite.alpha = quad.alpha;
    sprite.blendMode = quad.additive ? 'add' : 'normal';
    sprite.visible = true;
  }
  for (const sprite of root.children.slice(used)) sprite.visible = false;
};

/** A character put together from its clothes and its weapon, feet at the origin, facing right. */
export const createDressedBody = ({ own }: TDressedArt) => {
  const root = new Container();
  const weapon = own.parts.find(({ type }) => type === PART.weapon);
  const poses: Partial<Record<TAnimationName, TPose>> = {
    ...ANIMATIONS,
    ...(weapon && getShotAnimations(weapon)),
  };

  const show = (animation: TAnimationName, time: number, isLooping: boolean) => {
    const pose = poses[animation] ?? ANIMATIONS.idle;
    // Every part loops by itself, for up to 10 seconds: cut short, eyes blink too often and heads jump.
    const at = isLooping ? time : Math.min(time, (pose.frames - 1) * pose.frameDuration);
    draw(root, own, pose, pose.start + at);
  };
  show('idle', 0, true);
  return { root, show };
};

/** What a ghost keeps of its looks. */
const GHOST_PARTS = new Set<number>([
  PART.hair,
  PART.hat,
  PART.eye,
  PART.glasses,
  PART.mouth,
  PART.ear,
  PART.face,
]);
/** The body in the place of the head, so that the face of whoever died fits on it. */
const GHOST_RECT = [-27, -71, 37, 57];
const GHOST_TEXTURE = 'ghost';
/** Eyes closed and the mouth moving, as in a video of the original (AQPctz, 140 to 141 s); 24 keeps it still. */
const GHOST_FACE = 18;
/** So that the face is as light as in a video of the original. */
const GHOST_BRIGHTNESS = 1.1;
/** From the feet the face would have, up to the middle of the ghost. */
const GHOST_MIDDLE = -52;

/**
 * The ghost of a character, around the origin: its whole head in black and white on the body of a
 * ghost, its eyes closed, as in videos of the original.
 */
export const createGhostBody = ({ own }: TDressedArt, body: Texture) => {
  const root = new Container();
  const parts = own.parts.flatMap((part): TOutfitPart[] => {
    if (GHOST_PARTS.has(part.type)) return [part];
    if (part.type !== PART.head) return [];
    const poses = Object.entries(part.poses).map(([pose, nodes]) => [
      pose,
      nodes?.map((placed) => ({
        ...placed,
        node: { ...placed.node, texture: GHOST_TEXTURE, rect: GHOST_RECT, uv: [0, 0, 1, 1] },
      })),
    ]);
    return [{ ...part, poses: Object.fromEntries(poses) as TOutfitPart['poses'] }];
  });
  const look = { ...own, parts, textures: new Map([...own.textures, [GHOST_TEXTURE, body]]) };
  root.pivot.y = GHOST_MIDDLE;
  const filter = new ColorMatrixFilter({ resolution: 'inherit' });
  filter.desaturate();
  filter.brightness(GHOST_BRIGHTNESS, true);
  root.filters = filter;
  return {
    root,
    setTime: (time: number) => {
      draw(root, look, { ...STANDS.calm, face: GHOST_FACE }, time);
    },
  };
};
