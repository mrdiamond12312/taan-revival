import {
  getPowerId,
  BOOST_IDS,
  ITEM_IDS,
  MISSIONS,
  NUKES,
  pickOutfit,
  type TDyes,
  type TMapSprite,
  type TSex,
  WEAPONS,
} from '@taan/game';
import { Assets, Rectangle, Texture } from 'pixi.js';

import { DIGITS, getUiUrl } from '@/constants/ui-art';
import { loadLook, type TLook } from '@/game/outfit';
import { getBadge } from '@/helpers/get-badge';
import type { THoleArt } from '@/pages/match/components/MatchBoard/helpers/dig-mask';
import { watchLoading } from '@/pages/match/components/MatchBoard/helpers/watch-loading';
import {
  getCharacterMeta,
  getCharacterSheetUrl,
  getItemUrl,
  getOutfits,
  getScene,
  getSceneTextureUrl,
  getWeaponIds,
  type TCharacterMeta,
} from '@/services/art/api-services';

/*
 * The art is optional: whatever is missing comes back undefined and is drawn with shapes instead.
 * It stays loaded for the next match, as every match uses the same few files.
 */

/** Drawn beforehand, as scarecrows are. */
type TSheetArt = { meta: TCharacterMeta; textures: Texture[] };
/** Put together from its clothes and its weapon. */
export type TDressedArt = { own: TLook<Texture> };
export type TCharacterArt = TSheetArt | TDressedArt;
/** An animation as the original keeps it: its parts, each with its own movement. */
export type TSceneArt = { sprites: TMapSprite[]; textures: Map<string, Texture> };
/** `bundle` is what flies until its signal is lost, and then each sprite of `missile` is one that may drop. */
type TShotArt = Partial<Record<'missile' | 'trail' | 'explosion' | 'bundle', TSceneArt>>;
export type TWeaponArt = TShotArt & { special: TShotArt; backdrop?: TSceneArt };

const orUndefined = <T>(promise: Promise<T>) => promise.catch(() => undefined);

/** Cuts a sheet into its frames, row by row. */
const loadFrames = async (
  url: string,
  { frameWidth, frameHeight }: { frameWidth: number; frameHeight: number },
) => {
  const { source } = await Assets.load<Texture>(url);
  const columns = Math.max(1, Math.floor(source.width / frameWidth));
  const rows = Math.max(1, Math.floor(source.height / frameHeight));
  return Array.from({ length: columns * rows }, (_, index) => {
    const x = (index % columns) * frameWidth;
    const y = Math.floor(index / columns) * frameHeight;
    return new Texture({ source, frame: new Rectangle(x, y, frameWidth, frameHeight) });
  });
};

const loadCharacter = async (id: string): Promise<TSheetArt> => {
  const meta = await getCharacterMeta(id);
  return { meta, textures: await loadFrames(getCharacterSheetUrl(id), meta) };
};

export const loadScene = async (folder: string, scene: string): Promise<TSceneArt> => {
  const sprites = await getScene(folder, scene);
  const names = [...new Set(sprites.map(({ texture }) => texture))];
  const textures = await Promise.all(
    names.map(
      async (name) => [name, await Assets.load<Texture>(getSceneTextureUrl(folder, name))] as const,
    ),
  );
  return { sprites, textures: new Map(textures) };
};

const loadShot = async (id: string, suffix: string): Promise<TShotArt> => {
  const [missile, trail, explosion] = await Promise.all(
    ['missile', 'trail', 'explosion'].map((name) =>
      orUndefined(loadScene(`weapons/${id}/shot`, `${name}${suffix}`)),
    ),
  );
  // Better forms and those with POWER have longer names.
  const hasBundle = WEAPONS.some((weapon) => id.startsWith(weapon.id) && weapon.hang);
  const bundle = hasBundle
    ? await orUndefined(loadScene(`weapons/${id}/shot`, `bundle${suffix}`))
    : undefined;
  return { missile, trail, explosion, bundle };
};

/** As pixels, since only the part on the ground is drawn. */
const loadHole = async (folder: string, name: string): Promise<THoleArt> => {
  const response = await fetch(getSceneTextureUrl(folder, name));
  const picture = await createImageBitmap(await response.blob());
  const { width, height } = picture;
  const context = new OffscreenCanvas(width, height).getContext('2d');
  if (!context) throw new Error('No canvas to read the picture with');
  context.drawImage(picture, 0, 0);
  return { size: height, pixels: context.getImageData(0, 0, width, height).data };
};

/** By the `art` of a crater. */
export const loadHoles = async (weaponIds: string[]) => {
  // A special shot has all the missiles that a plain one has.
  const others = WEAPONS.filter(({ id }) => weaponIds.includes(id)).flatMap((weapon) =>
    weapon.specialVolley.flatMap(({ crater }) => crater?.art ?? []),
  );
  // These have no other one for the special shot.
  const plainOnly = new Set([...weaponIds.map(getPowerId), ...Object.keys(NUKES)]);
  const ids = [...new Set([...weaponIds, ...others, ...plainOnly])];
  const holes = await Promise.all(
    ids.map(async (id) => {
      const folder = `weapons/${id}/shot`;
      const plain = await orUndefined(loadHole(folder, 'hole'));
      // Not all have another one for the special shot.
      const special = plainOnly.has(id)
        ? undefined
        : await orUndefined(loadHole(folder, 'hole-special'));
      return [
        [id, plain],
        [`${id}-special`, special ?? plain],
      ] as const;
    }),
  );
  return new Map<string, THoleArt | undefined>(holes.flat());
};

const loadWeapon = async (id: string): Promise<TWeaponArt> => {
  const [shot, special, backdrop] = await Promise.all([
    loadShot(id, ''),
    loadShot(id, '-special'),
    orUndefined(loadScene(`weapons/${id}/backdrop`, 'scene')),
  ]);
  return { ...shot, special, backdrop };
};

/** By the name of their art. */
export const loadMonsters = async (monsterIds: string[]) =>
  new Map(
    await Promise.all(
      monsterIds.map(async (id) => [id, await orUndefined(loadCharacter(id))] as const),
    ),
  );

/** The bridge is as in the original; the others are guessed from what the boxes look like. */
const BOX_KINDS: Partial<Record<string, string>> = {
  horrorbeach: 'forest',
  jungle: 'forest',
  temple: 'forest',
  piramid: 'desert',
  hallowin: 'haloween',
  jack: 'haloween',
  icecastle: 'merry01',
  horn: 'merry01',
  treasure: 'sea',
  booche: 'sea',
  maple: 'bur',
};

/** What hangs in the air on this map, and what may be in it by item. */
export const loadItems = async (mapId: string) => {
  const folder = `effects/box-${BOX_KINDS[mapId] ?? 'default'}`;
  const [start, idle, caught, ...icons] = await Promise.all([
    orUndefined(loadScene(folder, 'start')),
    orUndefined(loadScene(folder, 'idle')),
    orUndefined(loadScene(folder, 'catch')),
    ...ITEM_IDS.map((id) => orUndefined(Assets.load<Texture>(getItemUrl(`${id}-icon`)))),
  ]);
  const trails = await Promise.all(
    BOOST_IDS.map(
      async (id) => [id, await orUndefined(loadScene(`items/${id}`, 'trail'))] as const,
    ),
  );
  return {
    box: { start, idle, caught },
    trails: new Map(trails),
    icons: new Map(ITEM_IDS.map((id, index) => [id, icons[index]])),
  };
};
export type TBoxArt = Awaited<ReturnType<typeof loadItems>>['box'];

const EFFECTS = [
  'item/scene',
  'special/scene',
  'turn/yours',
  'turn/marker-red',
  'turn/marker-blue',
  'death/grave',
  'death/ghost',
  'ghost/body',
  'ghost-target/scene',
  'status/poison',
  'status/stun',
  'status/freeze',
  'status/root',
  'status/rage',
  'ready/burst',
  'ready/aura',
  'boomerang/turned',
  'boomerang/sparkles',
  'boomerang/hit',
  'gravitydagger/lost',
] as const;
const VERSUS_EFFECTS = ['end/red', 'end/blue', 'captain/red', 'captain/blue'] as const;
const MISSION_EFFECTS = [
  'mission/clear',
  'mission/all-clear',
  'mission/failed',
  'mission/level-final',
] as const;

/** The animated badge of a player's level. */
export const loadBadge = (level: number) =>
  orUndefined(loadScene('effects/level', String(getBadge(level))));

/** By folder and name. */
export const loadEffects = async (missionId: string | undefined) => {
  const levels = Array.from(
    { length: (MISSIONS[missionId ?? '']?.levels.length ?? 1) - 1 },
    (_, index) => `mission/level-${index + 1}`,
  );
  const paths = [...EFFECTS, ...(missionId ? [...MISSION_EFFECTS, ...levels] : VERSUS_EFFECTS)];
  const art = await Promise.all(
    paths.map(async (path) => {
      const [folder = '', name = ''] = path.split('/');
      return [path, await orUndefined(loadScene(`effects/${folder}`, name))] as const;
    }),
  );
  return new Map<string, TSceneArt | undefined>(art);
};

/** By player: dressed, with the weapon in the hands. */
export const loadCharacters = async (
  players: {
    id: string;
    form: string;
    outfit: number[];
    dyes?: TDyes | undefined;
    sex?: TSex | undefined;
  }[],
) => {
  const outfits = (await orUndefined(getOutfits())) ?? [];
  const art = await Promise.all(
    players.map(async ({ id, form, outfit, dyes, sex }) => {
      const worn = pickOutfit(id, outfits, outfit, sex);
      const own = await orUndefined(
        loadLook([...worn, form], dyes, async (source) =>
          typeof source === 'string' ? Assets.load<Texture>(source) : Texture.from(source, true),
        ),
      );
      return [id, own && { own }] as const;
    }),
  );
  return new Map(art);
};

/** 0 to 9, for the numbers over someone who was hit. */
export const loadDamageDigits = async () => {
  const [cellWidth, height, widths] = DIGITS['damage-red'];
  const picture = await orUndefined(Assets.load<Texture>(getUiUrl('digits-damage-red')));
  if (!picture) return [];
  return widths.map((width, digit) => {
    const x = digit * cellWidth + Math.floor((cellWidth - width) / 2);
    return new Texture({ source: picture.source, frame: new Rectangle(x, 0, width, height) });
  });
};

const loadPicture = (name: string) => orUndefined(Assets.load<Texture>(getUiUrl(name)));
/** What shows the angle next to the character. */
export const loadAim = async () => {
  const [arc, line] = await Promise.all([loadPicture('aim-arc'), loadPicture('aim-line')]);
  return { arc, line };
};

/** Pixi draws text once, with whatever font is there by then. */
export const loadFont = () => orUndefined(document.fonts.load("700 15px 'TAAN'"));

/** All of them, and the better forms that these players have: `cannon2-power` next to `cannon-power`. */
export const loadWeapons = async (
  players: { weaponId: string; form: string }[],
  onProgress: (share: number) => void,
) => {
  const plain = (await orUndefined(getWeaponIds())) ?? [];
  const better = players
    .filter(({ weaponId, form }) => form !== weaponId)
    .flatMap(({ weaponId, form }) =>
      plain.filter((id) => id.startsWith(weaponId)).map((id) => id.replace(weaponId, form)),
    );
  const ids = [...new Set([...plain, ...better])];
  const loads = ids.map(async (id) => [id, await loadWeapon(id)] as const);
  watchLoading(loads, onProgress);
  return new Map(await Promise.all(loads));
};
