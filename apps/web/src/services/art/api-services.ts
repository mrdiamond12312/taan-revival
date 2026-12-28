import type {
  TBingoCatalog,
  TBonePose,
  TDye,
  TEquipment,
  TMapSprite,
  TOutfit,
  TOutfitPart,
} from '@taan/game';
import urlcat from 'urlcat';

import { hasScene } from '@/constants/assets';
import { API_ENDPOINTS } from '@/services/art/api-path';
import { request } from '@/services/request';

export type TAnimation = { frames: number[]; frameDuration: number };
export type TAnimationName =
  | 'idle'
  | 'walk'
  | 'charge'
  | 'laugh'
  | 'hurt'
  | 'dead'
  | 'shoot'
  | 'again'
  | 'shoot-special'
  /** Getting ready for a special shot. */
  | 'special';

export type TCharacterMeta = {
  frameWidth: number;
  frameHeight: number;
  /** The feet, in frame pixels. */
  originX: number;
  originY: number;
  animations: { idle: TAnimation } & Partial<Record<TAnimationName, TAnimation>>;
};

/** `rate` is in percent. `$` stands for the turns left, `%` for how many are still to be hit. */
export type TSpeechLine = { when: string; max: number; rate: number; text: string };

/** Everything to wear. */
export const getOutfits = () => request<TOutfit[]>(API_ENDPOINTS.OUTFITS);
/** What clothes and jewelry add to a character, and the jewelry itself. */
export const getEquipment = () => request<TEquipment>(API_ENDPOINTS.EQUIPMENT);
export const getBingoCatalog = () => request<TBingoCatalog>(API_ENDPOINTS.BINGO);
export const getBingoPictureUrl = (name: string) => urlcat(API_ENDPOINTS.BINGO_PICTURE, { name });
export const getDyes = () => request<TDye[]>(API_ENDPOINTS.DYES);
/** A picture as the original has it, for `decodeSpriteImage` to color. */
export const getUndyedPicture = async (url: string): Promise<Uint8Array> => {
  const { ok, body } = await fetch(url.replace(/webp$/, '0iz'));
  if (!ok || !body) throw new Error(`Could not load ${url} without its colors`);
  const unpacked = new Response(body.pipeThrough(new DecompressionStream('gzip')));
  return new Uint8Array(await unpacked.arrayBuffer());
};
/** By bone and pose. */
export const getBones = () => request<TBonePose[][]>(API_ENDPOINTS.BONES);
export const getOutfitParts = (id: string) =>
  request<TOutfitPart[]>(urlcat(API_ENDPOINTS.OUTFIT_PARTS, { id }));
export const getOutfitTextureUrl = (id: string, name: string) =>
  urlcat(API_ENDPOINTS.OUTFIT_TEXTURE, { id, name });

export const getCharacterMeta = (id: string) =>
  request<TCharacterMeta>(urlcat(API_ENDPOINTS.CHARACTER, { id }));
export const getCharacterSheetUrl = (id: string) => urlcat(API_ENDPOINTS.CHARACTER_SHEET, { id });

export const getWeaponIds = () => request<string[]>(API_ENDPOINTS.WEAPONS);
/** The original's own words, in Vietnamese. */
export type TWeaponText = { description: string; tip: string };
export const getWeaponTexts = () =>
  request<Partial<Record<string, TWeaponText>>>(API_ENDPOINTS.WEAPON_TEXTS);
export const getWeaponIconUrl = (id: string) => urlcat(API_ENDPOINTS.WEAPON_ICON, { id });
export const getWeaponNameUrl = (id: string, size: 'name' | 'name-small' = 'name') =>
  urlcat(API_ENDPOINTS.WEAPON_NAME, { id, size });
/** An animated picture: `name` in a folder that also holds its textures. */
export const getScene = async (folder: string, name: string) => {
  if (!hasScene(`${folder}/${name}`)) throw new Error(`There is no ${name} in ${folder}`);
  return request<TMapSprite[]>(
    API_ENDPOINTS.SCENE.replace(':folder', folder).replace(':name', name),
  );
};
export const getSceneTextureUrl = (folder: string, texture: string) =>
  API_ENDPOINTS.SCENE_TEXTURE.replace(':folder', folder).replace(':name', texture);
export const getSpecialButtonUrl = (id: string) =>
  urlcat(API_ENDPOINTS.WEAPON_SPECIAL_BUTTON, { id });
/** By level. */
export const getSpeech = (missionId: string) =>
  request<TSpeechLine[][]>(urlcat(API_ENDPOINTS.SPEECH, { id: missionId }));

export const getItemUrl = (id: string) => urlcat(API_ENDPOINTS.ITEM, { id });

export type TSounds = { effects: Partial<Record<string, string>>; music: string[] };
export const getSounds = () => request<TSounds>(API_ENDPOINTS.SOUNDS);
/** Older Safaris cannot play Ogg: next to each such file is the large one it was made from. */
const canPlayOgg = (): boolean => new Audio().canPlayType('audio/ogg; codecs="vorbis"') !== '';
export const getSoundUrl = (file: string) =>
  urlcat(API_ENDPOINTS.SOUND, { file: canPlayOgg() ? file : file.replace(/ogg$/, 'wav') });
