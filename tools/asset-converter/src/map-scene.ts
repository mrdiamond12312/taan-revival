import type {
  TMapLayer,
  TMapMove,
  TMapPivotTrack,
  TMapScene,
  TMapSpawn,
  TMapSprite,
  TMapTrack,
} from '@taan/game';

import { findEmitter } from './scene-file';

/*
 * The client's map.0m scenes: a tree of records, each led by 0x47aa, the checksum of its
 * class name and its index, and later named by 0x47bb and that index.
 *
 * shortcut: records are found by their class instead of parsed in sequence, so a class
 * missing below is silently ignored; parse in sequence if a map turns out to lack something.
 */

const RECORD = 0x47aa;
const REFERENCE = 0x47bb;
const TEXT = 0x27aa;
const TEXT_REFERENCE = 0x27bb;

const SPRITE_CLASS = 0x0dc5032e;
const RENDER_CLASS = 0x2359054b;
const MESH_CLASS = 0x1a790496;
const TERRAIN_CLASS = 0x110c038d;
const FRAMES_CLASS = 0x1f1504c0;
const MOVE_CLASS = 0x1f1b04c1;
const TURN_CLASS = 0x1f2b04c4;
const FADE_CLASS = 0x295a0575;
const SCALE_CLASS = 0x29750577;

const RECORD_HEADER_SIZE = 8;
const D3D_BLEND_ONE = 2;
/** From the end of a mesh's texture name to the flag that says it has a rectangle. */
const MESH_RECT_FLAG_OFFSET = 43;
/** From a mesh's rectangle to the class of the animation that follows it, if any. */
const MESH_ANIMATION_OFFSET = 37;
const FRAME_KEY_SIZE = 8;
const MOVE_KEY_SIZE = 16;
const VALUE_KEY_SIZE = 12;
const LAYER_TRAILER_SIZE = 17;
const SPAWN_SIZE = 10;
const MAXIMUM_SPAWNS = 32;

export type TTerrainPiece = { x: number; y: number; width: number; height: number; cells: Buffer };

export type TParsedMap = { scene: TMapScene; terrain: TTerrainPiece[]; skippedSprites: number };

const classMarker = (classId: number): Buffer => {
  const marker = Buffer.alloc(6);
  marker.writeUInt16LE(RECORD, 0);
  marker.writeUInt32LE(classId, 2);
  return marker;
};

const findRecords = (bytes: Buffer, classId: number): number[] => {
  const marker = classMarker(classId);
  const offsets: number[] = [];
  for (let at = bytes.indexOf(marker); at >= 0; at = bytes.indexOf(marker, at + 1))
    offsets.push(at);
  return offsets;
};

const readText = (bytes: Buffer, at: number): { text: string; end: number } => {
  const end = at + 4 + bytes.readUInt32LE(at) * 2;
  return { text: bytes.toString('utf16le', at + 4, end), end };
};

const readFloats = (bytes: Buffer, at: number, count: number): number[] =>
  Array.from({ length: count }, (_, index) => bytes.readFloatLE(at + index * 4));

const readTransform = (bytes: Buffer, at: number): TMapSprite['transform'] => {
  const [xx = 1, xy = 0, , yx = 0, yy = 1] = readFloats(bytes, at, 9);
  const [x = 0, y = 0] = readFloats(bytes, at + 36, 3);
  const [scaleX = 1, scaleY = 1] = readFloats(bytes, at + 48, 3);
  return [xx * scaleX, xy * scaleX, yx * scaleY, yy * scaleY, x, y];
};

type TFrames = Pick<
  TMapSprite,
  'frames' | 'frameWidth' | 'frameHeight' | 'isFlippedX' | 'isFlippedY' | 'duration'
>;

/** Reads the texture coordinates after a mesh's rectangle, and the frames that replace them. */
const readFrames = (bytes: Buffer, rectAt: number): TFrames => {
  const [left = 0, top = 0, right = 1, bottom = 1] = readFloats(bytes, rectAt + 16, 4);
  // Either a texture or a rectangle that runs backwards mirrors the sprite.
  const flips = {
    isFlippedX: right < left !== bytes.readInt32LE(rectAt + 8) < bytes.readInt32LE(rectAt),
    isFlippedY: bottom < top !== bytes.readInt32LE(rectAt + 12) < bytes.readInt32LE(rectAt + 4),
  };

  const animation = rectAt + MESH_ANIMATION_OFFSET;
  if (bytes.indexOf(classMarker(FRAMES_CLASS), animation) !== animation) {
    return {
      ...flips,
      frames: [{ at: 0, x: Math.min(left, right), y: Math.min(top, bottom) }],
      frameWidth: Math.abs(right - left),
      frameHeight: Math.abs(bottom - top),
      duration: 0,
    };
  }

  const grid = animation + RECORD_HEADER_SIZE + 4;
  const columns = bytes.readUInt16LE(grid + 8);
  const [frameWidth = 1, frameHeight = 1] = readFloats(bytes, grid + 10, 2);
  const count = bytes.readUInt16LE(grid + 18);
  const keysAt = grid + 20;
  if (count === 0)
    return { ...flips, frames: [{ at: 0, x: 0, y: 0 }], frameWidth, frameHeight, duration: 0 };
  return {
    ...flips,
    frames: Array.from({ length: count }, (_, index) => {
      const key = keysAt + index * FRAME_KEY_SIZE;
      const frame = bytes.readUInt16LE(key + 4);
      return {
        at: bytes.readUInt32LE(key),
        x: (frame % columns) * frameWidth,
        // Frames past the last row start over, as the client's repeating textures do.
        y: (Math.floor(frame / columns) * frameHeight) % 1,
      };
    }),
    frameWidth,
    frameHeight,
    duration: bytes.readUInt32LE(keysAt + count * FRAME_KEY_SIZE + 1),
  };
};

type TTrackRecord = { keysAt: number; count: number; duration: number; end: number };

/** Every track holds its key count, its keys, one byte, and its duration. */
const findTrack = (sprite: Buffer, classId: number, keySize: number): TTrackRecord | undefined => {
  const start = sprite.indexOf(classMarker(classId));
  if (start < 0) return undefined;
  const count = sprite.readUInt16LE(start + RECORD_HEADER_SIZE + 4);
  const keysAt = start + RECORD_HEADER_SIZE + 6;
  const durationAt = keysAt + count * keySize + 1;
  return { keysAt, count, duration: sprite.readUInt32LE(durationAt), end: durationAt + 4 };
};

const readTrack = (sprite: Buffer, { keysAt, count, duration }: TTrackRecord): TMapTrack => ({
  duration,
  keys: Array.from({ length: count }, (_, index) => {
    const key = keysAt + index * VALUE_KEY_SIZE;
    return { at: sprite.readUInt32LE(key), value: sprite.readFloatLE(key + 4) };
  }),
});

const readPivotTrack = (sprite: Buffer, classId: number): TMapPivotTrack | undefined => {
  const track = findTrack(sprite, classId, VALUE_KEY_SIZE);
  if (!track?.count) return undefined;
  // From the sprite's corner, which follows it.
  const [x = 0, y = 0, left = 0, top = 0] = readFloats(sprite, track.end, 4);
  return { ...readTrack(sprite, track), pivot: { x: left + x, y: top + y } };
};

const readMove = (sprite: Buffer): TMapMove | undefined => {
  const track = findTrack(sprite, MOVE_CLASS, MOVE_KEY_SIZE);
  if (!track) return undefined;
  const keys = Array.from({ length: track.count }, (_, index) => {
    const key = track.keysAt + index * MOVE_KEY_SIZE;
    const [x = 0, y = 0] = readFloats(sprite, key + 4, 2);
    return { at: sprite.readUInt32LE(key), x, y };
  });
  // The keys' bounds come first, then two sways.
  const sways = [track.end + 16, track.end + 28].flatMap((at) => {
    const period = sprite.readUInt32LE(at);
    const [x = 0, y = 0] = readFloats(sprite, at + 4, 2);
    return period > 0 && (x !== 0 || y !== 0) ? [{ period, x, y }] : [];
  });
  const isMoving = sways.length > 0 || keys.some(({ x, y }) => x !== 0 || y !== 0);
  return isMoving ? { duration: track.duration, keys, sways } : undefined;
};

export const readTracks = (
  sprite: Buffer,
): Pick<TMapSprite, 'move' | 'turn' | 'fade' | 'scale' | 'emitter'> => {
  const fade = findTrack(sprite, FADE_CLASS, VALUE_KEY_SIZE);
  return {
    move: readMove(sprite),
    turn: readPivotTrack(sprite, TURN_CLASS),
    fade: fade?.count ? readTrack(sprite, fade) : undefined,
    scale: readPivotTrack(sprite, SCALE_CLASS),
    emitter: findEmitter(sprite),
  };
};

const readSprites = (
  bytes: Buffer,
  terrainStart: number,
): { sprites: Map<number, TMapSprite>; skipped: number } => {
  const starts = findRecords(bytes, SPRITE_CLASS);
  const textures = new Map<number, string>();
  const sprites = new Map<number, TMapSprite>();
  let skipped = 0;

  starts.forEach((start, position) => {
    const next = starts[position + 1] ?? bytes.length;
    const end = start < terrainStart ? Math.min(next, terrainStart) : next;
    const index = bytes.readUInt16LE(start + 6);
    const { text: name, end: nameEnd } = readText(bytes, start + RECORD_HEADER_SIZE);

    const render = bytes.indexOf(classMarker(RENDER_CLASS), nameEnd);
    const mesh = bytes.indexOf(classMarker(MESH_CLASS), nameEnd);
    if (render < 0 || mesh < 0 || mesh > end) {
      skipped++;
      return;
    }

    const textureAt = mesh + RECORD_HEADER_SIZE + 1;
    const textureKind = bytes.readUInt16LE(textureAt);
    const textureIndex = bytes.readUInt16LE(textureAt + 2);
    let textureEnd = textureAt + 4;
    if (textureKind === TEXT) {
      const texture = readText(bytes, textureEnd);
      textures.set(textureIndex, texture.text);
      textureEnd = texture.end;
    }
    const texture = textures.get(textureIndex);
    const hasRect = bytes.readUInt8(textureEnd + MESH_RECT_FLAG_OFFSET) === 1;
    if ((textureKind !== TEXT && textureKind !== TEXT_REFERENCE) || !texture || !hasRect) {
      skipped++;
      return;
    }

    const rectAt = textureEnd + MESH_RECT_FLAG_OFFSET + 1;
    const left = bytes.readInt32LE(rectAt);
    const top = bytes.readInt32LE(rectAt + 4);
    const right = bytes.readInt32LE(rectAt + 8);
    const bottom = bytes.readInt32LE(rectAt + 12);
    sprites.set(index, {
      name,
      texture,
      blendMode:
        bytes.readUInt32LE(render + RECORD_HEADER_SIZE + 5) === D3D_BLEND_ONE ? 'add' : 'normal',
      rect: {
        x: Math.min(left, right),
        y: Math.min(top, bottom),
        width: Math.abs(right - left),
        height: Math.abs(bottom - top),
      },
      ...readFrames(bytes, rectAt),
      transform: readTransform(bytes, nameEnd + 4),
      ...readTracks(bytes.subarray(start, end)),
    });
  });
  return { sprites, skipped };
};

const readTerrain = (bytes: Buffer): TTerrainPiece[] =>
  findRecords(bytes, TERRAIN_CLASS).map((start) => {
    const rectAt = start + RECORD_HEADER_SIZE + 13;
    const x = bytes.readInt32LE(rectAt);
    const y = bytes.readInt32LE(rectAt + 4);
    const width = bytes.readInt32LE(rectAt + 8) - x;
    const height = bytes.readInt32LE(rectAt + 12) - y;
    const cellsAt = rectAt + 16;
    return { x, y, width, height, cells: bytes.subarray(cellsAt, cellsAt + width * height) };
  });

/** A layer ends with its depth, its size, the map's size, and the records it holds. */
const readLayers = (bytes: Buffer, sprites: Map<number, TMapSprite>) => {
  const layers: (TMapLayer & { mapWidth: number; mapHeight: number })[] = [];
  const reference = Buffer.from(Uint16Array.of(REFERENCE).buffer);

  for (let at = bytes.indexOf(reference); at >= 0; at = bytes.indexOf(reference, at + 2)) {
    const trailer = at - LAYER_TRAILER_SIZE;
    if (trailer < 0) continue;
    const depth = bytes.readFloatLE(trailer);
    const width = bytes.readUInt16LE(trailer + 4);
    const height = bytes.readUInt16LE(trailer + 6);
    const count = bytes.readUInt32LE(trailer + 13);
    const isLayer =
      Math.abs(depth) >= 1 &&
      Math.abs(depth) < 10_000 &&
      width > 100 &&
      height > 100 &&
      count > 0 &&
      count < 1000;
    if (!isLayer || at + count * 4 > bytes.length) continue;

    const children = Array.from({ length: count }, (_, child) => at + child * 4);
    if (!children.every((child) => bytes.readUInt16LE(child) === REFERENCE)) continue;

    layers.push({
      depth,
      width,
      height,
      mapWidth: bytes.readUInt16LE(trailer + 8),
      mapHeight: bytes.readUInt16LE(trailer + 10),
      sprites: children.flatMap((child) => {
        const sprite = sprites.get(bytes.readUInt16LE(child + 2));
        return sprite ? [sprite] : [];
      }),
    });
  }
  return layers;
};

/** The spawn table closes the file, before one last byte. A map without one gets none. */
const readSpawns = (bytes: Buffer, width: number, height: number): TMapSpawn[] => {
  for (let count = 2; count <= MAXIMUM_SPAWNS; count++) {
    const tableAt = bytes.length - 1 - count * SPAWN_SIZE;
    if (bytes.readUInt32LE(tableAt - 4) !== count) continue;
    const spawns = Array.from({ length: count }, (_, index) => {
      const at = tableAt + index * SPAWN_SIZE;
      return {
        x: bytes.readInt32LE(at),
        y: bytes.readInt32LE(at + 4),
        team: bytes.readUInt8(at + 8),
      };
    });
    if (spawns.every(({ x, y }) => x >= 0 && y >= 0 && x < width && y < height)) return spawns;
  }
  return [];
};

export const parseMapScene = (id: string, bytes: Buffer): TParsedMap => {
  const terrainStart = findRecords(bytes, TERRAIN_CLASS)[0] ?? bytes.length;
  const { sprites, skipped } = readSprites(bytes, terrainStart);
  const layers = readLayers(bytes, sprites);
  const [first] = layers;
  if (!first) throw new Error(`Map ${id} has no layers`);

  const { mapWidth: width, mapHeight: height } = first;
  return {
    scene: {
      id,
      width,
      height,
      layers: layers
        .filter((layer) => layer.mapWidth === width && layer.mapHeight === height)
        .map((layer) => ({
          depth: layer.depth,
          width: layer.width,
          height: layer.height,
          sprites: layer.sprites,
        }))
        .sort((a, b) => b.depth - a.depth),
      spawns: readSpawns(bytes, width, height),
    },
    terrain: readTerrain(bytes),
    skippedSprites: skipped,
  };
};
