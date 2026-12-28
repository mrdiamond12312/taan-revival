import { existsSync } from 'node:fs';
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { basename, dirname, extname, join, resolve } from 'node:path';
import { gzipSync } from 'node:zlib';

import {
  getUpgradeType,
  type TAbilityRange,
  ANIMATIONS,
  collectCharacter,
  decodeSpriteImage,
  DEFAULT_SKIN,
  multiply,
  JEWELRY,
  PART,
  type TBingoCard,
  type TBingoCatalog,
  type TBonePose,
  type TDye,
  type TMapSprite,
  type TMatrix,
  type TEquipment,
  type TOutfit,
  type TOutfitPart,
  type TPalettes,
  type TPose,
  type TSceneNode,
  type TTrack,
  UPGRADES,
} from '@taan/game';
import sharp from 'sharp';

import { compressSound } from './compress-sound';
import { readTexts } from './data-table';
import { decodeDds, type TImage } from './dds-image';
import { drawBoomerang, drawHeldBoomerang } from './draw-boomerang';
import { drawHeldMarbles, drawMarbles } from './draw-marbles';
import { drawHeldTetrisGun, drawTetrisGun } from './draw-tetris-gun';
import { easeStop } from './ease-stop';
import {
  readAbilityTexts,
  readBingoCards,
  readDyes,
  readItems,
  readShop,
  type TOffer,
} from './item-tables';
import { readJmdArchive } from './jmd-archive';
import { makeSounds } from './make-sounds';
import { spinAround } from './paint';
import { parseBody, parseItem, parseScene } from './scene-file';
import { renderQuads } from './scene-renderer';

const OUTPUT = resolve(import.meta.dirname, '../../../apps/web/public/assets');
const DEFAULT_CLIENT = resolve(import.meta.dirname, '../../../..');
const CLIENT = resolve(process.argv[2] ?? DEFAULT_CLIENT);
const DATA = join(CLIENT, 'Data');

const SHEET_WIDTH = 2048;
const TGA_HEADER_SIZE = 18;
const PALETTE_COLORS = 256;

/** Each weapon, and what its sounds are called. */
const WEAPONS = {
  cannon: 'canon',
  bee: 'bee',
  crossbow: 'arrow',
  dynamite: 'tnt',
  fan: 'fan',
  fish: 'fish',
  flyingdagger: 'flydagger',
  gun: 'gun',
  hammer: 'hammer',
  paper: 'paper',
  thunder: 'thunder',
  dragon: 'dragon',
  budu: 'budu',
};

/** Those that are not the original's. */
const DRAWN_WEAPONS = ['boomerang', 'gravitydagger', 'marbles'];
/** Those whose better form is the original's too. */
const UPGRADED = UPGRADES.filter((id) => !DRAWN_WEAPONS.includes(id));

const EFFECTS = {
  'card-select': 'fx_ui/resultcard_select.wav',
  move: 'fx_ch/move.wav',
  gauge: 'fx_ch/gauge.wav',
  'gauge-stop': 'fx_ch/gaugestop.wav',
  turn: 'fx_ch/turn.wav',
  hurry: 'fx_ch/timehurryup.wav',
  death: 'fx_ch/death.wav',
  'game-start': 'fx_stage/stage_game_start.wav',
  'game-end': 'fx_stage/stage_game_end.wav',
  aim: 'fx_ch/protractor.wav',
  charged: 'fx_ch/special_fullcharge.wav',
  special: 'fx_wp/sp_effect.wav',
  'item-use': 'fx_item/item_use.wav',
  'item-get': 'fx_item/item_get.wav',
  'item-appear': 'fx_item/item_appear.wav',
  'ghost-appear': 'fx_ghost/ghost_appear.wav',
  'ghost-move': 'fx_ghost/ghost_move.wav',
  'ghost-target': 'fx_ghost/ghost_destnation.wav',
  'ghost-get': 'fx_ghost/ghost_get.wav',
  'ghost-use': 'fx_ghost/ghost_use.wav',
  'nuclear-fire': 'fx_wp/nuclear_normal_shot.wav',
  'nuclear-fly': 'fx_wp/nuclear_normal_fly.wav',
  'nuclear-explosion': 'fx_wp/nuclear_normal_exp.wav',
  'nuclear-power-fire': 'fx_wp/nuclear_power_shot.wav',
  'nuclear-power-fly': 'fx_wp/nuclear_power_fly.wav',
  'nuclear-power-explosion': 'fx_wp/nuclear_power_exp.wav',
  'fan-0-explosion': 'fx_wp/fan_normal_exp.wav',
  'fan-1-explosion': 'fx_wp/fan_normal_exp.wav',
  'fan-2-explosion': 'fx_wp/fan_power_exp.wav',
  'fan-3-explosion': 'fx_wp/fan_power_exp.wav',
  'fan-4-explosion': 'fx_wp/fan_sp_exp.wav',
  'fan-4-fly': 'fx_wp/fan_power_fly.wav',
};
/** What each weapon has, by the end of its name in the client. The dragon lacks some. */
const WEAPON_EFFECTS = {
  fire: 'normal_shot',
  fly: 'normal_fly',
  explosion: 'normal_exp',
  'power-fire': 'power_shot',
  'power-fly': 'power_fly',
  'power-explosion': 'power_exp',
  'special-fire': 'sp_shot',
  'special-fly': 'sp_fly',
  'special-explosion': 'sp_exp',
};

/** The tracks from 36 on are shorter ones for elsewhere. */
const LAST_MUSIC = 35;

/** The dyes are for slots 1 to 3 of the items. */
const CHARACTERS = {
  male: {
    skin: 'skin_p_default',
    dyes: ['o_saddlebrown', 'a_originalwhite', 'b_blue'],
    items: [
      'clothes/clothes_m_default1',
      'head/head_c_default',
      'hair/hair_m_defaultman2',
      'eye/eye_m_beauboy',
      'mouth/mouth_m_default',
    ],
  },
  female: {
    skin: 'skin_p_default',
    dyes: ['r_pink', 'a_originalwhite', 'b_blue'],
    items: [
      'clothes/clothes_w_default1',
      'head/head_c_default',
      'hair/hair_w_defaultwoman2',
      'eye/eye_w_chungsoon',
      'mouth/mouth_w_default',
    ],
  },
};

/** The scarecrows are drawn whole, as clothes, and blow up when they die. */
const MONSTER_COUNT = 9;
const MONSTER_ANIMATIONS = {
  idle: ANIMATIONS.idle,
  walk: ANIMATIONS.walk,
  hurt: ANIMATIONS.hurt,
  dead: { ...ANIMATIONS.dead, pose: 26, frames: 20 },
};

const ITEMS = [
  'double',
  'triple',
  'triple_spread',
  'plus1',
  'plus2',
  'power',
  'nuclear',
  'guided',
  ...Array.from({ length: 10 }, (_, i) => `damage${String((i + 1) * 5).padStart(2, '0')}`),
];

type TFiles = ReadonlyMap<string, Buffer>;

/** The tables do not care for capitals, but the key of an archive is its exact name. */
const readArchive = async (path: string): Promise<TFiles> => {
  const wanted = `${basename(path)}.jmd`.toLowerCase();
  const folder = join(DATA, dirname(path));
  const file = (await readdir(folder)).find((name) => name.toLowerCase() === wanted);
  if (!file) throw new Error(`There is no ${path}`);
  return readJmdArchive(await readFile(join(folder, file)), basename(file, '.jmd'));
};

const fileOf = (files: TFiles, name: string): Buffer => {
  const file = files.get(name);
  if (!file) throw new Error(`${name} is missing from its archive`);
  return file;
};

const readTextures = async (files: TFiles, palettes: TPalettes): Promise<Map<string, TImage>> => {
  const textures = new Map<string, TImage>();
  for (const [path, file] of files) {
    const extension = extname(path);
    const name = basename(path, extension);
    if (extension === '.0i') {
      const { pixels, ...size } = decodeSpriteImage(file, palettes);
      textures.set(name, { ...size, pixels: Buffer.from(pixels.buffer) });
    }
    if (extension === '.dds') textures.set(name, decodeDds(file));
    if (extension === '.png') {
      const { data, info } = await sharp(file)
        .ensureAlpha()
        .raw()
        .toBuffer({ resolveWithObject: true });
      textures.set(name, { width: info.width, height: info.height, pixels: data });
    }
  }
  return textures;
};

/** Cuts the empty edges off all frames alike, and writes them in rows. Returns the cut. */
const writeSheet = async (frames: TImage[], target: string) => {
  const size = frames[0]?.width ?? 0;
  let [left, top, right, bottom] = [size, size, 0, 0];
  for (const { pixels } of frames) {
    for (let index = 0; index < size * size; index++) {
      if (pixels.readUInt8(index * 4 + 3) === 0) continue;
      const x = index % size;
      const y = Math.floor(index / size);
      left = Math.min(left, x);
      right = Math.max(right, x + 1);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y + 1);
    }
  }
  if (right === 0) throw new Error(`${target} would be empty`);

  const width = right - left;
  const height = bottom - top;
  const columns = Math.min(frames.length, Math.floor(SHEET_WIDTH / width));
  const rows = Math.ceil(frames.length / columns);
  const sheet = Buffer.alloc(columns * width * rows * height * 4);
  frames.forEach(({ pixels }, frame) => {
    for (let y = 0; y < height; y++) {
      const from = ((top + y) * size + left) * 4;
      const row = Math.floor(frame / columns) * height + y;
      const to = (row * columns + (frame % columns)) * width * 4;
      pixels.copy(sheet, to, from, from + width * 4);
    }
  });
  await sharp(sheet, { raw: { width: columns * width, height: rows * height, channels: 4 } })
    .webp({ quality: 90 })
    .toFile(target);
  return { left, top, width, height };
};

/** No longer than the client shows it. */
const EXPLOSION_TIME = 3000;
/** Longer than anything flies. */
const FLIGHT_TIME = 60_000;

const open = (file: Buffer) => {
  if (file.toString('latin1', 0, 4) !== 'DDS ') return sharp(file);
  const { width, height, pixels } = decodeDds(file);
  return sharp(pixels, { raw: { width, height, channels: 4 } });
};

/** The name twice: large for the title, small for below the icon. */
const NAMES = {
  name: { left: 0, top: 0, width: 183, height: 24 },
  'name-small': { left: 0, top: 24, width: 83, height: 16 },
};

const convertIcon = async (id: string, icons: TFiles): Promise<string> => {
  const folder = join(OUTPUT, 'weapons', id);
  await mkdir(folder, { recursive: true });
  const icon = icons.get(`${id}_icon.dds`);
  if (icon) await open(icon).webp({ quality: 90 }).toFile(join(folder, 'icon.webp'));
  const names = icons.get(`${id}_icon_text.dds`);
  if (names) {
    for (const [name, area] of Object.entries(NAMES)) {
      await open(names)
        .extract(area)
        .webp({ quality: 92 })
        .toFile(join(folder, `${name}.webp`));
    }
  }
  return folder;
};

const readValues = ({ keys, once, duration }: TTrack, length: number) => ({
  // One that holds its last value is stretched to where the scene is over.
  duration: once ? Math.max(duration, length) : duration,
  keys: keys.map(({ time, values: [value = 0] }) => ({ at: time, value })),
});

type TPlacedNode = { node: TSceneNode; transform: TMatrix };

const placeNodes = (node: TSceneNode, parent: TMatrix = [1, 0, 0, 1, 0, 0]): TPlacedNode[] => {
  const transform = multiply(parent, node.transform as unknown as TMatrix);
  return [{ node, transform }, ...node.children.flatMap((child) => placeNodes(child, transform))];
};

/**
 * The node and all below it as sprites of a map, which the client can already animate. The
 * furthest is first: a node may be in front of its own children, as the fire of an explosion is.
 */
const toMapSprites = (root: TSceneNode, length: number): TMapSprite[] =>
  placeNodes(root)
    .sort((a, b) => b.node.depth - a.node.depth)
    .flatMap((placed) => toMapSprite(placed, length));

const toMapSprite = ({ node, transform }: TPlacedNode, length: number): TMapSprite[] => {
  const { texture, additive, rect, uv, frames, move, alpha, scale, turn, emitter } = node;
  if (!texture || !rect) return [];

  const [left = 0, top = 0, right = 0, bottom = 0] = rect;
  const [uvLeft = 0, uvTop = 0, uvRight = 1, uvBottom = 1] = uv;
  const pivotOf = ({ pivot: [x, y] }: TTrack) => ({ x, y });
  const sprite: TMapSprite = {
    name: texture,
    texture,
    blendMode: additive ? 'add' : 'normal',
    rect: { x: left, y: top, width: right - left, height: bottom - top },
    frames: frames?.keys.map(({ time, values: [frame = 0] }) => ({
      at: time,
      x: (frame % frames.columns) * frames.width,
      y: Math.floor(frame / frames.columns) * frames.height,
    })) ?? [{ at: 0, x: Math.min(uvLeft, uvRight), y: Math.min(uvTop, uvBottom) }],
    frameWidth: frames?.width ?? Math.abs(uvRight - uvLeft),
    frameHeight: frames?.height ?? Math.abs(uvBottom - uvTop),
    isFlippedX: uvRight < uvLeft,
    isFlippedY: uvBottom < uvTop,
    duration: frames ? (frames.once ? Math.max(frames.duration, length) : frames.duration) : 0,
    transform: [...transform],
    ...(move?.keys.length && {
      move: {
        duration: move.once ? Math.max(move.duration, length) : move.duration,
        keys: move.keys.map(({ time, values: [x = 0, y = 0] }) => ({ at: time, x, y })),
        sways: [],
      },
    }),
    ...(alpha?.keys.length && { fade: readValues(alpha, length) }),
    ...(scale?.keys.length && { scale: { ...readValues(scale, length), pivot: pivotOf(scale) } }),
    ...(turn?.keys.length && { turn: { ...readValues(turn, length), pivot: pivotOf(turn) } }),
    emitter,
  };
  return [sprite];
};

/** Writes `<name>.json` and the textures next to it. `length` is how long the client shows it. */
const convertScene = async (
  files: TFiles,
  path: string,
  target: string,
  name: string,
  length: number,
): Promise<void> => {
  const sprites = toMapSprites(parseScene(fileOf(files, path)), length);
  await writeScene(files, dirname(path), sprites, target, name);
};

const writeScene = async (
  files: TFiles,
  folder: string,
  sprites: TMapSprite[],
  target: string,
  name: string,
): Promise<void> => {
  await mkdir(target, { recursive: true });
  for (const texture of new Set(sprites.map((sprite) => sprite.texture))) {
    const path = join(folder, texture).replaceAll('\\', '/');
    await open(files.get(`${path}.dds`) ?? fileOf(files, `${path}.png`))
      .webp({ quality: 90 })
      .toFile(join(target, `${texture}.webp`));
  }
  await writeFile(join(target, `${name}.json`), JSON.stringify(sprites));
};

/** What fills the sky before a special shot, around the middle of the screen. */
const BACKDROP_TIME = 2500;

/** Five rows: three of a light running over it, pressed, disabled. */
const SPECIAL_BUTTON = { left: 0, top: 0, width: 52, height: 255 };

const convertWeapon = async (id: string, icons: TFiles): Promise<void> => {
  const folder = await convertIcon(id, icons);
  await open(fileOf(icons, `${id}_sp_button.dds`))
    .extract(SPECIAL_BUTTON)
    .webp({ quality: 92 })
    .toFile(join(folder, 'special-button.webp'));

  const files = await readArchive(`weapon/weapon_${id}`);

  await convertScene(files, 'sp/backpannel.0m', join(folder, 'backdrop'), 'scene', BACKDROP_TIME);

  await convertShot(files, id, 0, '', join(folder, 'shot'));
  // The dragon has only one kind of shot.
  if (files.has('missile_2.0m')) {
    await convertShot(files, id, 2, '-special', join(folder, 'shot'));
  }
  const powerGrade = files.has('missile_1.0m') ? 1 : 0;
  await convertShot(files, id, powerGrade, '', join(OUTPUT, `weapons/${id}-power/shot`));
  console.log(`weapon ${id}`);
};

/** What a ring turns the weapon into. Its files are named like those of the plain one, whose backdrop and button it keeps. */
const convertBetterForm = async (id: string, icons: TFiles): Promise<void> => {
  const form = `${id}2`;
  const folder = await convertIcon(form, icons);
  const files = await readArchive(`weapon/weapon_${form}`);
  await convertShot(files, id, 0, '', join(folder, 'shot'));
  await convertShot(files, id, 2, '-special', join(folder, 'shot'));
  await convertShot(files, id, 1, '', join(OUTPUT, `weapons/${form}-power/shot`));
  if (id === 'fan') await convertFans(form);
  console.log(`weapon ${form}`);
};

/** The burnt edge of the hole, and to its right the inside of the hole, which is red in the mask. */
const convertHole = async (files: TFiles, name: string, target: string): Promise<void> => {
  const edge = sharp(fileOf(files, `${name}.png`));
  const mask = sharp(fileOf(files, `${name}_attr.png`)).ensureAlpha();
  const { data, info } = await mask.raw().toBuffer({ resolveWithObject: true });
  const { width, height } = info;
  const inside = Buffer.alloc(data.length);
  for (let at = 0; at < data.length; at += 4) {
    if (data.readUInt8(at) > 127) inside.writeUInt8(255, at + 3);
  }
  const raw = { width, height, channels: 4 } as const;
  await edge
    .ensureAlpha()
    .extend({ right: width, background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .composite([{ input: inside, raw, left: width, top: 0 }])
    .webp({ lossless: true })
    .toFile(target);
};

/** Each fan of a throw is another one, down to a tiny one. */
const FANS = [0, 1, 2, 3, 4];
const convertFans = async (form: string): Promise<void> => {
  const files = await readArchive(`weapon/weapon_${form}`);
  for (const fan of FANS) {
    await convertShot(files, 'fan', fan, '', join(OUTPUT, `weapons/${form}-${fan}/shot`));
  }
};

/** What some items fire with any weapon. */
const convertNukes = async (): Promise<void> => {
  const files = await readArchive('weapon/weapon_nuclear');
  await convertShot(files, 'nuclear', 0, '', join(OUTPUT, 'weapons/nuclear/shot'));
  await convertShot(files, 'nuclear', 1, '', join(OUTPUT, 'weapons/nuclear-power/shot'));
};

/** What flies, what it leaves behind, and what happens where it lands. */
const convertShot = async (
  files: TFiles,
  id: string,
  grade: number,
  suffix: string,
  target: string,
) => {
  const missile = toMapSprites(parseScene(fileOf(files, `missile_${grade}.0m`)), FLIGHT_TIME);
  const body = missile
    .filter(({ emitter }) => !emitter)
    .map(({ turn, ...rest }) => ({
      ...rest,
      ...(turn && {
        turn:
          id === 'flyingdagger' ? spinAround(turn.pivot) : { ...turn, keys: easeStop(turn.keys) },
      }),
    }));
  const trail = missile.filter(({ emitter }) => emitter);
  await writeScene(files, '.', body, target, `missile${suffix}`);
  await writeScene(files, '.', trail, target, `trail${suffix}`);
  const explosion = `explosion_${grade}.0m`;
  await convertScene(files, explosion, target, `explosion${suffix}`, EXPLOSION_TIME);
  await convertHole(files, `${id}_${grade}_explosion`, join(target, `hole${suffix}.webp`));
};

/** A few are packed: a byte tells how many colors follow, or how often the next one repeats. */
const PACKED = 10;

const readPalette = (file: Buffer): Buffer => {
  const isPacked = file.readUInt8(2) === PACKED;
  const pixelSize = file.readUInt8(16) / 8;
  const palette = Buffer.alloc(PALETTE_COLORS * 4, 255);
  let at = TGA_HEADER_SIZE;
  let shade = 0;
  while (shade < PALETTE_COLORS) {
    const packet = isPacked ? file.readUInt8(at++) : 0;
    const isRepeated = packet > 127;
    for (let count = packet % 128; count >= 0; count--, shade++) {
      palette.set([file.readUInt8(at + 2), file.readUInt8(at + 1), file.readUInt8(at)], shade * 4);
      if (!isRepeated) at += pixelSize;
    }
    if (isRepeated) at += pixelSize;
  }
  return palette;
};

const DEFAULT_PALETTE = 'skin_p_default';

/** Without dyes: everything keeps the first palette, which is the skin. */
const readPalettes = async (skin: string, dyes: string[]): Promise<Buffer[]> => {
  const skins = await readArchive('character/palette_skin');
  const colors = await readArchive('character/palette_item');
  // A glossy color may be there only as the plain one.
  const read = (dye: string) =>
    readPalette(
      colors.get(`${dye}.tga`) ??
        skins.get(`${dye}.tga`) ??
        fileOf(colors, `${dye.replace(/[+-]$/, '')}.tga`),
    );
  return [readPalette(fileOf(skins, `${skin}.tga`)), ...dyes.map(read)];
};

const MONSTER_SIZE = 256;

const convertMonster = async (id: string, bones: TBonePose[][]): Promise<void> => {
  const files = await readArchive(`character/clothes/${id}`);
  const textures = await readTextures(files, await readPalettes(DEFAULT_PALETTE, []));
  const parts = [{ type: PART.clothes, ...readPieces(files) }];
  const size = MONSTER_SIZE;
  const draw = (table: TPose, time: number): TImage =>
    renderQuads(collectCharacter(parts, bones, table, time), size, textures);

  const frames: TImage[] = [];
  const animations = Object.fromEntries(
    Object.entries(MONSTER_ANIMATIONS).map(([name, table]) => [
      name,
      {
        frames: Array.from({ length: table.frames }, (_, frame) => {
          const image = draw(table, table.start + frame * table.frameDuration);
          const same = frames.findIndex(({ pixels }) => pixels.equals(image.pixels));
          return same < 0 ? frames.push(image) - 1 : same;
        }),
        frameDuration: table.frameDuration,
      },
    ]),
  );

  const folder = join(OUTPUT, 'characters', id);
  await mkdir(folder, { recursive: true });
  const cut = await writeSheet(frames, join(folder, 'sheet.webp'));
  const meta = {
    frameWidth: cut.width,
    frameHeight: cut.height,
    originX: size / 2 - cut.left,
    originY: size / 2 - cut.top,
    animations,
  };
  await writeFile(join(folder, 'meta.json'), JSON.stringify(meta));
  console.log(`character ${id}: ${frames.length} frames of ${cut.width}x${cut.height}`);
};

/** What hangs in the air, by its archive. */
const BOXES = ['default', 'forest', 'desert', 'haloween', 'merry01', 'sea', 'bur'];

const BOX_SCENES = { start: 'itembox_start.0m', idle: 'itembox.0m', catch: 'itembox_catch.0m' };
const BOX_TIME = 1000;

/** Around a character that uses an item, or its charge. */
const convertAuras = async (): Promise<void> => {
  const item = await readArchive('item/item_itemuse');
  await convertScene(item, 'itemuse_effect_01.0m', join(OUTPUT, 'effects/item'), 'scene', 2200);
  const special = await readArchive('item/item_specialweapon');
  const target = join(OUTPUT, 'effects/special');
  await convertScene(special, 'special_effect_character.0m', target, 'scene', 700);
};

/** What the interface animates: from an archive to a folder, with how long each scene is shown. */
const UI_SCENES: Record<string, Record<string, [path: string, length: number]>> = {
  gameinf: {
    'turn/yours': ['yourturn/gui_yourturn', 2000],
    'turn/marker-red': ['turnselect/gui_turnselect_red', 0],
    'turn/marker-blue': ['turnselect/gui_turnselect_blue', 0],
    'death/grave': ['die_animation/die_animation', 3_600_000],
    'death/ghost': ['die_animation/ghost', 3_600_000],
    'end/red': ['gameresult/redteamwin', 4000],
    'end/blue': ['gameresult/blueteamwin', 4000],
  },
  // Around whoever has a full charge: once when it gets full, then for as long as it is.
  powerup: { 'ready/burst': ['pow_01', 1500], 'ready/aura': ['pow_02', 0] },
  resultstage: {
    'result/win': ['result_win/win_bg', 0],
    'result/lose': ['result_lose/lose_bg', 0],
  },
  boss: { 'captain/red': ['boss_flag_r', 0], 'captain/blue': ['boss_flag_b', 0] },
  // Next to the names of players; `103` is for every level that has none of its own.
  level: Object.fromEntries(
    Array.from({ length: 103 }, (_, index): [string, [string, number]] => [
      `level/${index + 1}`,
      [`level${index === 102 ? '_default' : String(index + 1).padStart(3, '0')}`, 0],
    ]),
  ),
  // Apart, as both have a texture of the same name.
  ghost: {
    'ghost/body': ['ghost_effect/ghost_effect1', 0],
    'ghost-target/scene': ['ghost_target/ghost_target', 0],
  },
  charactereffect: {
    'status/poison': ['poison/poison', 0],
    'status/stun': ['stun/stun', 0],
    'status/freeze': ['freeze_small/freeze_small', 0],
    'status/root': ['freeze_big/freeze_big', 0],
    'status/rage': ['lowhppowerup/lowhppowerup', 0],
  },
  missionui: {
    'mission/clear': ['sprite/mission_clear', 4000],
    'mission/all-clear': ['sprite/mission_allclear', 4000],
    'mission/failed': ['sprite/mission_failed', 4000],
    'mission/level-final': ['sprite/mission_level_final', 2000],
    ...Object.fromEntries(
      Array.from({ length: 9 }, (_, index): [string, [string, number]] => [
        `mission/level-${index + 1}`,
        [`sprite/mission_level_0${index + 1}`, 2000],
      ]),
    ),
  },
};

const convertUiScenes = async (): Promise<void> => {
  for (const [archive, scenes] of Object.entries(UI_SCENES)) {
    const files = await readArchive(`ui/ui_${archive}`);
    for (const [name, [path, length]] of Object.entries(scenes)) {
      const target = join(OUTPUT, 'effects', dirname(name));
      await convertScene(files, `${path}.0m`, target, basename(name), length);
    }
  }
};

/** The first of a button's four rows is how it normally looks. */
const convertItems = async (): Promise<void> => {
  const folder = join(OUTPUT, 'items');
  await mkdir(folder, { recursive: true });
  for (const id of ITEMS) {
    const files = await readArchive(`item/item_${id}`);
    const image = (await readTextures(files, [])).get('item_button_img');
    if (!image) throw new Error(`The item ${id} has no picture`);
    const { width, height, pixels } = image;
    await sharp(pixels, { raw: { width, height, channels: 4 } })
      .extract({ left: 0, top: 0, width: 64, height: 64 })
      .webp({ quality: 92 })
      .toFile(join(folder, `${id}.webp`));
    await open(files.get('item_icon.dds') ?? fileOf(files, 'item_icon.png'))
      .webp({ quality: 92 })
      .toFile(join(folder, `${id}-icon.webp`));
    // What more damage leaves behind a missile. Each has a scene and a texture of the same name.
    if (files.has('item.0m')) {
      await convertScene(files, 'item.0m', join(folder, id), 'trail', FLIGHT_TIME);
    }
  }
  const special = await readArchive('item/item_specialweapon');
  await open(fileOf(special, 'item_icon.dds'))
    .webp({ quality: 92 })
    .toFile(join(folder, 'special.webp'));
  for (const kind of BOXES) {
    const files = await readArchive(`item/item_itembox_${kind}`);
    for (const [name, path] of Object.entries(BOX_SCENES)) {
      await convertScene(files, path, join(OUTPUT, 'effects', `box-${kind}`), name, BOX_TIME);
    }
  }
  console.log(`${ITEMS.length} items`);
};

const convertSounds = async (): Promise<void> => {
  const folder = join(OUTPUT, 'sounds');
  await mkdir(folder, { recursive: true });
  const sources: Record<string, string> = { ...EFFECTS };
  for (const [weapon, sound] of Object.entries(WEAPONS)) {
    for (const [name, source] of Object.entries(WEAPON_EFFECTS)) {
      sources[`${weapon}-${name}`] = `fx_wp/${sound}_${source}.wav`;
    }
  }

  const effects: Record<string, string> = {};
  for (const archive of ['fx_ch', 'fx_ghost', 'fx_item', 'fx_stage', 'fx_ui', 'fx_wp']) {
    const files = await readArchive(`sound/fx/${archive}`);
    for (const [name, source] of Object.entries(sources)) {
      if (!source.startsWith(`${archive}/`)) continue;
      // The dragon sounds the same with more power.
      const file =
        files.get(basename(source)) ?? files.get(basename(source).replace('_power_', '_normal_'));
      if (!file) continue;
      effects[name] = `${name}.ogg`;
      await writeFile(join(folder, `${name}.wav`), file);
    }
  }
  for (const name of await makeSounds(folder)) effects[name] = `${name}.ogg`;
  // The wave files stay, for browsers that cannot play the small ones.
  for (const name of Object.keys(effects)) {
    const wave = await readFile(join(folder, `${name}.wav`));
    await writeFile(join(folder, `${name}.ogg`), await compressSound(wave));
  }
  const music = (await readdir(join(DATA, 'sound/bgm')))
    .map((archive) => /^bgm_(\d+)_.+(?=\.jmd$)/.exec(archive))
    .filter((match) => match && Number(match[1]) <= LAST_MUSIC)
    .map((match) => `${match?.[0].slice('bgm_'.length)}.mp3`);
  for (const track of music) {
    const files = await readArchive(`sound/bgm/bgm_${basename(track, '.mp3')}`);
    await writeFile(join(folder, track), fileOf(files, track));
  }
  await writeFile(join(folder, 'index.json'), JSON.stringify({ effects, music }));
  console.log(`${Object.keys(effects).length} sound effects, ${music.length} music tracks`);
};

const writeIndex = (folder: string, entries: object): Promise<void> =>
  writeFile(join(OUTPUT, folder, 'index.json'), JSON.stringify(Object.keys(entries)));

/** Rounded to a hundredth of a pixel, which halves the files. */
const writeJson = (path: string, data: unknown): Promise<void> =>
  writeFile(
    path,
    JSON.stringify(data, (_, value: unknown) =>
      typeof value === 'number' ? Math.round(value * 10_000) / 10_000 : value,
    ),
  );

/** With `dyeIds` it can be had in other colors, and these are the ones it comes in. */
type TPiece = { type: number; path: string; skin?: string; dyes: string[]; dyeIds?: number[] };

const DARK_AND_LIGHT = [0, 255].map((shade) =>
  Array.from({ length: 4 }, () => new Uint8Array(PALETTE_COLORS * 4).fill(shade)),
);

/** Keeps a picture as it is, for the browser to color. False when it has nothing to color. */
const keepUndyed = async (file: Buffer | undefined, target: string): Promise<boolean> => {
  if (!file) return false;
  const [dark, light] = DARK_AND_LIGHT.map((all) =>
    Buffer.from(decodeSpriteImage(file, all).pixels),
  );
  if (!dark || !light || dark.equals(light)) return false;
  // Not `.gz`: servers tell the browser to unpack those by itself.
  await writeFile(`${target}.0iz`, gzipSync(file));
  return true;
};

/** As wide as the shop's pictures are. */
const STOCK_SIZE = 128;

/** What to draw, `parts.json`, with its textures next to it. */
const convertOutfit = async (id: string, pieces: TPiece[], icon?: string): Promise<void> => {
  const folder = join(OUTPUT, 'outfits', id);
  await mkdir(folder, { recursive: true });
  const parts: TOutfitPart[] = [];
  for (const { type, path, skin = DEFAULT_PALETTE, dyes, dyeIds } of pieces) {
    const files = await readArchive(`character/${path}`);
    const { poses, sways } = readPieces(files);
    // Named with other capitals here and there.
    const used = new Map(
      JSON.stringify(poses)
        .match(/(?<="texture":")[^"]+/g)
        ?.map((texture) => [texture.toLowerCase(), texture]),
    );
    const images = await readTextures(files, await readPalettes(skin, dyes));
    const undyed: string[] = [];
    for (const [name, { width, height, pixels }] of images) {
      const texture = used.get(name.toLowerCase());
      if (!texture) continue;
      await sharp(pixels, { raw: { width, height, channels: 4 } })
        .webp({ quality: 92 })
        .toFile(join(folder, `${texture}.webp`));
      if (dyeIds && (await keepUndyed(files.get(`${name}.0i`), join(folder, texture)))) {
        undyed.push(texture);
      }
    }
    parts.push({
      type,
      poses,
      ...(sways?.length && { sways }),
      ...(dyeIds && undyed.length > 0 && { colors: { textures: undyed, dyes: dyeIds } }),
    });
  }
  await writeJson(join(folder, 'parts.json'), parts);
  if (!icon) return;
  const files = await readArchive(`character/${icon}`);
  const palettes = await readPalettes(pieces[0]?.skin ?? DEFAULT_PALETTE, pieces[0]?.dyes ?? []);
  const images = await readTextures(files, palettes);
  // For the bag, and the larger one for the shop.
  for (const [name, source] of Object.entries({ icon: 'icon', stock: 'icon_stock' })) {
    // Some, such as the helmets, have only the small one, which the original's shop leaves out.
    const image = images.get(source) ?? images.get('icon');
    if (!image) continue;
    const { width, height, pixels } = image;
    await sharp(pixels, { raw: { width, height, channels: 4 } })
      .resize(name === 'stock' ? STOCK_SIZE : width)
      .webp({ quality: 92 })
      .toFile(join(folder, `${name}.webp`));
    if (pieces[0]?.dyeIds?.length) await keepUndyed(files.get(`${source}.0i`), join(folder, name));
  }
};

const readPieces = (files: TFiles): Omit<TOutfitPart, 'type'> => {
  const { poses, sways } = parseItem(fileOf(files, 'item.0m'));
  return { poses: Object.fromEntries(poses), sways };
};

/** The folders in `Data/character`. The ones not drawn on a character are left out. */
const FOLDERS: Partial<Record<number, string>> = {
  [PART.head]: 'head',
  [PART.hair]: 'hair',
  [PART.hat]: 'hat',
  [PART.eye]: 'eye',
  [PART.glasses]: 'eyeglass',
  [PART.mouth]: 'mouth',
  [PART.ear]: 'ear',
  [PART.face]: 'faceeff',
  [PART.clothes]: 'clothes',
  [PART.back]: 'backeffect',
  [PART.costume]: 'costume',
};
const SEXES = ['c', 'm', 'w'];
/** The same for the weapon a player holds, and for its better form. */
const HELD = [...Object.keys(WEAPONS), ...UPGRADED.map((id) => `${id}2`)];
/** An estimate, for costumes that were only given away. */
const COSTUME_PRICE = 15_000;

/**
 * What something costs for good, by what it costs for 30 days or for one. The first is what the
 * original asks for each of the 154 things it sells both ways. The second is an estimate.
 */
const FOR_GOOD: Partial<Record<number, number>> = { 30: 10 / 3, 1: 30 };

/** What the shop asks for something. The user wants all of it for good too. */
const findOffer = (offers: TOffer[], id: number): Partial<TOutfit> | undefined => {
  const own = offers
    .filter(({ itemId }) => itemId === id)
    .sort((a, b) => a.days - b.days || a.price - b.price)
    // Some are there twice.
    .filter((offer, index, all) => offer.days !== all[index - 1]?.days);
  const limited = own.filter(({ days }) => days > 0);
  const longest = limited.find(({ days }) => days === 30) ?? limited.at(-1);
  const best = own.find(({ days }) => days === 0) ?? longest;
  if (!best) return undefined;
  const { level, badge, days, price } = best;
  const factor = FOR_GOOD[days];
  const toPrice = ({ isGold, rubies }: TOffer, amount: number) => ({
    price: amount,
    ...(!isGold && { isSilver: true }),
    ...(rubies > 0 && { rubies }),
  });
  return {
    level,
    ...(badge && { badge }),
    ...toPrice(best, factor ? Math.round((price * factor) / 100) * 100 : price),
    // Those for 100 or 180 days alone cost more than anyone has: prizes, not goods.
    ...((days === 0 || factor) &&
      limited.length > 0 && {
        terms: limited.map((offer) => ({ days: offer.days, ...toPrice(offer, offer.price) })),
      }),
  };
};
const tidy = (name: string): string => name.replaceAll(/\s+/g, ' ').trim();

const convertHeld = async (): Promise<void> => {
  for (const id of HELD) {
    await convertOutfit(id, [{ type: PART.weapon, path: `weapon/${id}`, dyes: [] }]);
  }
  await drawHeldBoomerang(OUTPUT);
  await drawHeldMarbles(OUTPUT);
  await drawHeldTetrisGun(OUTPUT);
};

const convertOutfits = async (): Promise<void> => {
  const table = (name: string) => readFile(join(CLIENT, 'DataSub', name));
  // Those still named like a file were never finished, and one of them is not decent.
  const items = readItems(await table('data00.0m')).filter(
    ({ type, name }) => FOLDERS[type] && !/^clothes_/i.test(name),
  );
  const offers = readShop(await table('data01.0m'));
  const dyes = readDyes(await table('data04.0m'));
  const findDyes = (names: string[]) =>
    names.flatMap((name) => dyes.find(({ palette }) => palette === name)?.id ?? []);
  const outfits: TOutfit[] = [];

  for (const { id, name, type, sex, file, dyes: dyeIds, pieces, about } of items) {
    const path = `${FOLDERS[type]}/${FOLDERS[type]}_${SEXES[sex]}_${file}`;
    const known = dyeIds.flatMap((dye) => dyes.find((o) => o.id === dye) ?? []);
    const [first] = known;
    const own = {
      type,
      path,
      // The color of a head is that of all the skin.
      ...(type === PART.head && first
        ? { skin: first.palette, dyes: [] }
        : { dyes: known.map(({ palette }) => palette) }),
      dyeIds: known.map((dye) => dye.id),
    };
    const parts = pieces.flatMap((piece) => {
      // Two costumes name a piece that the client does not have.
      if (!existsSync(join(DATA, `character/${FOLDERS[piece.type]}/${piece.file}.jmd`))) return [];
      const [skin = '', ...rest] = piece.palettes;
      const isSkin = skin.startsWith('skin');
      return {
        type: piece.type,
        path: `${FOLDERS[piece.type]}/${piece.file}`,
        ...(isSkin && { skin }),
        dyes: isSkin ? rest : piece.palettes,
      };
    });
    try {
      await convertOutfit(String(id), type === PART.costume ? parts : [own], path);
    } catch (error) {
      console.warn(`outfit ${id} ${path} left out: ${String(error)}`);
      continue;
    }
    const best = findOffer(offers, id);
    outfits.push({
      id,
      name: tidy(name),
      type,
      sex: sex as TOutfit['sex'],
      types: type === PART.costume ? parts.map((part) => part.type) : [type],
      ...(type !== PART.costume && known.length > 0 && { dyes: own.dyeIds }),
      level: 1,
      ...(about && { about }),
      ...(type === PART.costume && { price: COSTUME_PRICE }),
      ...best,
    });
  }
  for (const [id, { skin, dyes: own, items: paths }] of Object.entries(CHARACTERS)) {
    const types = [PART.clothes, PART.head, PART.hair, PART.eye, PART.mouth];
    await convertOutfit(
      id,
      paths.map((path, index) => ({
        type: types[index] ?? 0,
        path,
        skin,
        dyes: own,
        dyeIds: types[index] === PART.head ? [DEFAULT_SKIN] : findDyes(own),
      })),
    );
  }
  await convertHeld();
  await writeJson(join(OUTPUT, 'outfits/bones.json'), await readBones());
  await writeFile(join(OUTPUT, 'outfits/index.json'), JSON.stringify(outfits));
  const [skin, ...palettes] = await readPalettes(
    DEFAULT_PALETTE,
    dyes.map(({ palette }) => palette),
  );
  const toText = (palette?: Buffer) => palette?.toString('base64') ?? '';
  const colors: TDye[] = [
    { id: DEFAULT_SKIN, name: '', tab: 0, isSkin: true, isPremium: true, palette: toText(skin) },
    ...dyes.map((dye, index) => ({ ...dye, palette: toText(palettes[index]) })),
  ];
  await writeFile(join(OUTPUT, 'outfits/dyes.json'), JSON.stringify(colors));
  console.log(`${outfits.length} outfits, ${outfits.filter(({ price }) => price).length} for sale`);
};

/** The folders in `Data/character` with nothing but pictures of jewelry. */
const JEWELRY_FOLDERS: Partial<Record<number, string>> = {
  [JEWELRY.necklace]: 'pendant',
  [JEWELRY.bracelet]: 'armlet',
  [JEWELRY.ring]: 'ring',
};

/** What clothes and jewelry add to a character. */
/** In the way of the original's, `[ name ] what it adds`, for the weapons that it does not have. */
const DRAWN_TEXTS = Object.fromEntries(
  Object.entries({
    boomerang: 'Boomerang ngọc bích',
    marbles: 'Túi bi thiên hà',
    gravitydagger: 'Súng xếp hình pha lê',
  }).map(([id, name]) => [getUpgradeType(id), `[ ${name} ] Lực tấn công chí mạng %+3.f`]),
);
/** A ring that may be for any weapon may be for these too, and adds as much. */
const addDrawn = (group: TAbilityRange[]): TAbilityRange[] => {
  const known = group.find(({ type }) => type === getUpgradeType('cannon'));
  if (!known) return group;
  return [...group, ...DRAWN_WEAPONS.map((id) => ({ ...known, type: getUpgradeType(id) }))];
};

const convertEquipment = async (): Promise<void> => {
  const table = (name: string) => readFile(join(CLIENT, 'DataSub', name));
  const items = readItems(await table('data00.0m'));
  const offers = readShop(await table('data01.0m'));
  const jewelry = items.filter(({ abilities }) => abilities.length > 0);
  const equipment: TEquipment = {
    texts: { ...readAbilityTexts(await table('data08.0m')), ...DRAWN_TEXTS },
    grades: Object.fromEntries(
      items.filter(({ type }) => FOLDERS[type]).map(({ id, grade }) => [id, grade]),
    ),
    jewelry: jewelry.map(({ id, name, type, abilities }) => ({
      id,
      name: tidy(name),
      type,
      level: 1,
      ...findOffer(offers, id),
      abilities: abilities.map(addDrawn),
    })),
  };
  for (const { id, type, file } of jewelry) {
    const folder = JEWELRY_FOLDERS[type];
    if (!folder) throw new Error(`Jewelry ${id} is of no known kind`);
    const files = await readArchive(`character/${folder}/${folder}_c_${file}`);
    await writeIcon(id, fileOf(files, 'icon.png'), 'icon');
    await writeIcon(id, fileOf(files, 'icon_stock.png'), 'stock');
  }
  await writeJson(join(OUTPUT, 'outfits/equipment.json'), equipment);
  console.log(`${equipment.jewelry.length} pieces of jewelry`);
};

const writeIcon = async (id: number, picture: Buffer, name: string): Promise<void> => {
  const folder = join(OUTPUT, 'outfits', String(id));
  await mkdir(folder, { recursive: true });
  await sharp(picture)
    .webp({ quality: 92 })
    .toFile(join(folder, `${name}.webp`));
};

const GEM_TYPE = 28;
/** The pictures of a gem: in the shop, and in a cell that is still empty or full. */
const GEM_PICTURES = { stock: 'stock', empty: 'back', full: 'up' };
/** Of the picture of a card, which has empty edges. */
const CARD_PICTURE = { left: 0, top: 0, width: 290, height: 321 };

/** The bingo cards on sale, the gems for them, and their pictures. */
const convertBingo = async (): Promise<void> => {
  const table = (name: string) => readFile(join(CLIENT, 'DataSub', name));
  const folder = join(OUTPUT, 'bingo');
  await mkdir(folder, { recursive: true });
  const write = (picture: Buffer, name: string) =>
    sharp(picture)
      .webp({ quality: 92 })
      .toFile(join(folder, `${name}.webp`));
  const offers = readShop(await table('data01.0m'));

  const jewels = await readArchive('countable/countable_jewel');
  const gems = readItems(await table('data00.0m')).filter(({ type }) => type === GEM_TYPE);
  for (const { id, file } of gems) {
    for (const [name, source] of Object.entries(GEM_PICTURES)) {
      await write(fileOf(jewels, `${file.toLowerCase()}_${source}.png`), `gem-${id}-${name}`);
    }
  }
  await write(fileOf(jewels, 'bingoitem_bonus_up.png'), 'free');
  await write(fileOf(jewels, 'bingoitem_item_back.png'), 'ring-empty');

  const boards = await readArchive('ui/ui_bingo');
  const cards: TBingoCard[] = [];
  for (const { art, ...card } of readBingoCards(await table('data09.0m'))) {
    const offer = offers.find(({ cardId }) => cardId === card.id);
    // The others were for events.
    if (!offer) continue;
    const picture = (end: string) => fileOf(boards, `bingo_board/${art.toLowerCase()}${end}.png`);
    await sharp(picture(''))
      .extract(CARD_PICTURE)
      .webp({ quality: 92 })
      .toFile(join(folder, `card-${card.id}.webp`));
    await write(picture('_icon'), `card-${card.id}-icon`);
    await write(picture('_small_icon'), `card-${card.id}-small`);
    const { level, price, badge, about } = offer;
    cards.push({ ...card, about: tidy(about), level, price, ...(badge && { badge }) });
  }
  const catalog: TBingoCatalog = {
    cards,
    // One at a time: more of them are no cheaper.
    gems: gems.map(({ id, name }) => ({
      id,
      name: tidy(name),
      level: 1,
      ...findOffer(
        offers.filter(({ count }) => count === 1),
        id,
      ),
    })),
  };
  await writeJson(join(OUTPUT, 'outfits/bingo.json'), catalog);
  console.log(`${cards.length} bingo cards, ${gems.length} gems`);
};

const readBones = async () =>
  parseBody(fileOf(await readArchive('character/body/body_c_default'), 'body.0m'));

const convertMonsters = async (): Promise<void> => {
  const bones = await readBones();
  for (let number = 1; number <= MONSTER_COUNT; number++) {
    await convertMonster(`monster_scarecrow_0${number}`, bones);
  }
};

const convertWeapons = async (): Promise<void> => {
  const icons = await readArchive('weapon/weapon_icon');
  for (const id of Object.keys(WEAPONS)) await convertWeapon(id, icons);
  for (const id of UPGRADED) await convertBetterForm(id, icons);
  await convertIcon('random', icons);
  await convertNukes();
  await convertFans('fan');
  await drawBoomerang(OUTPUT);
  await drawMarbles(OUTPUT);
  await drawTetrisGun(OUTPUT);
  const ids = [...Object.keys(WEAPONS), ...DRAWN_WEAPONS];
  const weapons = Object.fromEntries(ids.map((id) => [id, true]));
  const fans = Object.fromEntries(FANS.map((fan) => [`fan-${fan}`, true]));
  const powers = Object.fromEntries(ids.map((id) => [`${id}-power`, true]));
  const nukes = { nuclear: true, 'nuclear-power': true };
  await writeIndex('weapons', { ...weapons, ...powers, ...nukes, ...fans });
};

/** What the client's texts call the weapons. */
const TEXT_NAMES = {
  cannon: 'Canon',
  dynamite: 'Dynamite',
  gun: 'Gun',
  crossbow: 'Bow',
  paper: 'Paper',
  hammer: 'Hammer',
  fan: 'Fan',
  flyingdagger: 'Flyingdagger',
  bee: 'Bee',
  fish: 'Fish',
  thunder: 'Thunder',
  budu: 'Doll',
  random: 'Random',
};

/** What each weapon is good for, and what its stronger shots do. */
const convertTexts = async (): Promise<void> => {
  const texts = readTexts(await readFile(join(CLIENT, 'DataSub/data02.0m')));
  // The client breaks its lines by hand, for a narrower box.
  const read = (name: string) =>
    texts
      .get(name)
      ?.replaceAll(/\s*\r?\n(?!Đặc)/g, ' ')
      .trim() ?? '';
  const weapons = Object.entries(TEXT_NAMES).map(([id, name]) => {
    const [description, tip] = [read(`stWp${name}Desc`), read(`stWp${name}Tip`)];
    return [id, { description, tip }] as const;
  });
  await mkdir(join(OUTPUT, 'weapons'), { recursive: true });
  await writeFile(join(OUTPUT, 'weapons/texts.json'), JSON.stringify(Object.fromEntries(weapons)));
};

/** None depends on another, so they can also run side by side: name one after the client's folder. */
const PARTS: Record<string, () => Promise<void>> = {
  outfits: async () => {
    await convertOutfits();
    await convertEquipment();
  },
  held: convertHeld,
  equipment: convertEquipment,
  bingo: convertBingo,
  monsters: convertMonsters,
  items: convertItems,
  effects: async () => {
    await convertAuras();
    await convertUiScenes();
  },
  weapons: convertWeapons,
  sounds: convertSounds,
  texts: convertTexts,
};

for (const [name, convert] of Object.entries(PARTS)) {
  if (!process.argv[3] || process.argv[3] === name) await convert();
}
