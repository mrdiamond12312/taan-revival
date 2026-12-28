import type { TBonePose, TMapEmitter, TPoseNode, TSceneNode, TSway, TTrack } from '@taan/game';

/*
 * The client's .0m files, read in sequence. An object is led by 0x47aa, the checksum of its
 * class name and its index. An optional object follows a byte that says if it is there.
 *
 * - A node is a picture (or a group) with a position, child nodes and up to six tracks that
 *   animate it. Larger depths are further back.
 * - An item is what a character wears: per pose, the nodes to draw and the bone each hangs from.
 * - The body is the skeleton: where each bone is in each pose.
 */

const RECORD = 0x47aa;
const TEXT = 0x27aa;

const NODE_CLASS = 0x0dc5032e;
const RENDER_CLASS = 0x2359054b;
const MESH_CLASS = 0x1a790496;
const ITEM_CLASS = 0x2d3a05db;
const POSE_CLASS = 0x48220755;
const BODY_CLASS = 0x2d1505d2;
const FRAME_TRACK = 0x1f1504c0;
const MOVE_TRACK = 0x1f1b04c1;
const TURN_TRACK = 0x1f2b04c4;
const ALPHA_TRACK = 0x295a0575;
const SCALE_TRACK = 0x29750577;
const COLOR_TRACK = 0x29ce058e;
const EMITTER = 0x2a4b05ab;

const D3D_BLEND_ONE = 2;
const EMITTER_SIZE = 95;
/** From a mesh's texture to its depth among the nodes around it. */
const MESH_SETTINGS_SIZE = 39;

class SceneReader {
  position = 0;
  private readonly texts = new Map<number, string>();

  constructor(private readonly bytes: Buffer) {}

  byte = () => this.bytes.readUInt8(this.skip(1));
  short = () => this.bytes.readUInt16LE(this.skip(2));
  int = () => this.bytes.readInt32LE(this.skip(4));
  float = () => this.bytes.readFloatLE(this.skip(4));
  floats = (count: number) => Array.from({ length: count }, this.float);

  /** Moves past `size` bytes and returns where they start. */
  skip(size: number): number {
    this.position += size;
    return this.position - size;
  }

  name(): string {
    const size = this.int() * 2;
    const start = this.skip(size);
    return this.bytes.toString('utf16le', start, start + size);
  }

  /** A text is written out once, and later named by its index. */
  text(): string | undefined {
    const isNew = this.short() === TEXT;
    const index = this.short();
    if (isNew) this.texts.set(index, this.name());
    return this.texts.get(index);
  }

  record(...classes: number[]): number {
    const start = this.position;
    const isRecord = this.short() === RECORD;
    const classId = this.int();
    this.skip(2);
    if (!isRecord || !classes.includes(classId)) {
      throw new Error(`Unexpected object ${classId.toString(16)} at ${start}`);
    }
    return classId;
  }
}

const readEmitter = (reader: SceneReader): TMapEmitter => {
  const end = reader.position + EMITTER_SIZE;
  const amount = reader.short();
  const interval = reader.int();
  const spacing = reader.int();
  reader.skip(1);
  const life = reader.int();
  const extraLife = reader.int();
  const left = reader.int();
  const right = reader.int();
  reader.skip(3);
  const count = amount * reader.short();
  const top = reader.int();
  const bottom = reader.int();
  const velocity: [number, number] = [reader.float(), reader.float()];
  const gravity: [number, number] = [reader.float(), reader.float()];
  const angles: [number, number] = [reader.int(), reader.int()];
  const speedSpread = reader.float();
  const fadeIn = reader.int();
  const fadeOut = reader.int();
  reader.skip(8);
  const start = reader.int();
  const stop = reader.int();
  const randomFrames = reader.short();
  reader.position = end;
  return {
    interval,
    ...(spacing > 0 && { spacing }),
    count,
    life,
    extraLife,
    area: { left, right, top, bottom },
    velocity,
    gravity,
    angles,
    speedSpread,
    fadeIn,
    fadeOut,
    start,
    end: stop,
    randomFrames,
  };
};

/** Finds the emitter among one node's bytes. */
export const findEmitter = (node: Buffer): TMapEmitter | undefined => {
  const marker = Buffer.alloc(6);
  marker.writeUInt16LE(RECORD, 0);
  marker.writeUInt32LE(EMITTER, 2);
  const start = node.indexOf(marker);
  if (start < 0) return undefined;
  const reader = new SceneReader(node);
  // Past its index and the four bytes that every track starts with.
  reader.position = start + marker.length + 6;
  return readEmitter(reader);
};

const readKeys = (reader: SceneReader, readValues: () => number[]): TTrack => {
  const keys = Array.from({ length: reader.short() }, () => ({
    time: reader.int(),
    values: readValues(),
  }));
  return { keys, once: reader.byte() === 1, duration: reader.int(), pivot: [0, 0] };
};

/** Reads a track of any kind into the property of the node that it animates. */
const readTrack = (reader: SceneReader): Partial<TSceneNode> => {
  const kind = reader.record(
    FRAME_TRACK,
    MOVE_TRACK,
    TURN_TRACK,
    ALPHA_TRACK,
    SCALE_TRACK,
    COLOR_TRACK,
    EMITTER,
  );
  reader.skip(4);
  if (kind === EMITTER) return { emitter: readEmitter(reader) };

  if (kind === FRAME_TRACK) {
    const textureWidth = reader.short();
    const textureHeight = reader.short();
    const width = reader.short() / textureWidth;
    const height = reader.short() / textureHeight;
    const columns = reader.short();
    reader.skip(8);
    const track = readKeys(reader, () => {
      const frame = reader.short();
      reader.skip(2);
      return [frame];
    });
    reader.skip(1);
    return { frames: { ...track, columns, width, height } };
  }

  if (kind === COLOR_TRACK) {
    // Only used to dim lights, from white to nearly black, which on added light is the same as alpha.
    const track = readKeys(reader, () => {
      const [blue, green, red] = [reader.byte(), reader.byte(), reader.byte()];
      reader.skip(5);
      return [Math.max(blue, green, red) / 255];
    });
    reader.skip(1);
    return track.keys.length ? { alpha: track } : {};
  }

  const size = kind === MOVE_TRACK ? 2 : 1;
  const track = readKeys(reader, () => {
    const values = reader.floats(size);
    reader.skip(4);
    return values;
  });
  if (kind === MOVE_TRACK) {
    reader.skip(41);
    return { move: track };
  }
  if (kind === ALPHA_TRACK) {
    reader.skip(1);
    return { alpha: track };
  }
  // The pivot is stored from the picture's top left corner, which follows it.
  const [pivotX = 0, pivotY = 0, left = 0, top = 0] = reader.floats(4);
  track.pivot = [left + pivotX, top + pivotY];
  reader.skip(kind === TURN_TRACK ? 5 : 9);
  return kind === TURN_TRACK ? { turn: track } : { scale: track };
};

const readNode = (reader: SceneReader): TSceneNode => {
  reader.record(NODE_CLASS);
  reader.name();
  const children = Array.from({ length: reader.int() }, () => readNode(reader));
  const [xx = 1, xy = 0, , yx = 0, yy = 1] = reader.floats(9);
  const [x = 0, y = 0] = reader.floats(3);
  const [scaleX = 1, scaleY = 1] = reader.floats(3);
  reader.skip(32);

  const node: TSceneNode = {
    texture: undefined,
    additive: false,
    rect: undefined,
    uv: [],
    depth: 0,
    transform: [xx * scaleX, xy * scaleX, yx * scaleY, yy * scaleY, x, y],
    children,
  };
  if (reader.byte()) {
    reader.record(RENDER_CLASS);
    reader.skip(5);
    node.additive = reader.int() === D3D_BLEND_ONE;
    reader.skip(9);
  }
  if (reader.byte()) {
    reader.record(MESH_CLASS);
    if (reader.byte()) node.texture = reader.text();
    reader.skip(MESH_SETTINGS_SIZE);
    const localDepth = reader.float();
    if (reader.byte()) {
      node.rect = Array.from({ length: 4 }, reader.int);
      node.uv = reader.floats(4);
    }
    node.depth = reader.float() + localDepth;
  }
  while (reader.byte()) Object.assign(node, readTrack(reader));
  return node;
};

export const parseScene = (file: Buffer): TSceneNode => readNode(new SceneReader(file));

const readBonePose = (reader: SceneReader): TBonePose => ({
  x: reader.float(),
  y: reader.float(),
  move: reader.byte() ? readTrack(reader).move : undefined,
  turn: reader.byte() ? readTrack(reader).turn : undefined,
});

/** The nodes of each pose, by the number of the pose, and how it moves the skeleton. */
export const parseItem = (file: Buffer): { poses: Map<number, TPoseNode[]>; sways: TSway[] } => {
  const reader = new SceneReader(file);
  reader.record(ITEM_CLASS);
  reader.skip(8);
  const poses = new Map<number, TPoseNode[]>();
  const count = reader.byte();
  for (let pose = 0; pose < count; pose++) {
    if (!reader.byte()) continue;
    reader.record(POSE_CLASS);
    reader.skip(3);
    const nodes = Array.from({ length: reader.int() }, () => ({
      slot: reader.byte(),
      bone: reader.byte(),
      node: readNode(reader),
    }));
    poses.set(pose, nodes);
    reader.skip(1);
  }
  const sways = Array.from({ length: reader.byte() ? reader.int() : 0 }, () => ({
    bone: reader.byte(),
    pose: reader.byte(),
    ...readBonePose(reader),
  }));
  return { poses, sways };
};

/** The skeleton, as `bones[bone][pose]`. */
export const parseBody = (file: Buffer): TBonePose[][] => {
  const reader = new SceneReader(file);
  reader.record(BODY_CLASS);
  reader.skip(1);
  const bones = reader.byte();
  const poses = reader.byte();
  return Array.from({ length: bones }, () =>
    Array.from({ length: poses }, () => readBonePose(reader)),
  );
};
