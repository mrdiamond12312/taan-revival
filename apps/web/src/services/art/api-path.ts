import { ASSETS } from '@/constants/assets';

const CHARACTERS = `${ASSETS}/characters`;
const OUTFITS = `${ASSETS}/outfits`;
const BINGO = `${ASSETS}/bingo`;
const WEAPONS = `${ASSETS}/weapons`;
const ITEMS = `${ASSETS}/items`;
const MISSIONS = `${ASSETS}/missions`;
const SOUNDS = `${ASSETS}/sounds`;

export const API_ENDPOINTS = {
  CHARACTER: `${CHARACTERS}/:id/meta.json`,
  CHARACTER_SHEET: `${CHARACTERS}/:id/sheet.webp`,
  OUTFITS: `${OUTFITS}/index.json`,
  DYES: `${OUTFITS}/dyes.json`,
  BONES: `${OUTFITS}/bones.json`,
  OUTFIT_PARTS: `${OUTFITS}/:id/parts.json`,
  OUTFIT_TEXTURE: `${OUTFITS}/:id/:name.webp`,
  EQUIPMENT: `${OUTFITS}/equipment.json`,
  BINGO: `${OUTFITS}/bingo.json`,
  BINGO_PICTURE: `${BINGO}/:name.webp`,
  WEAPONS: `${WEAPONS}/index.json`,
  WEAPON_TEXTS: `${WEAPONS}/texts.json`,
  WEAPON_ICON: `${WEAPONS}/:id/icon.webp`,
  WEAPON_NAME: `${WEAPONS}/:id/:size.webp`,
  WEAPON_SPECIAL_BUTTON: `${WEAPONS}/:id/special-button.webp`,
  ITEM: `${ITEMS}/:id.webp`,
  /** The folder is a path of its own. */
  SCENE: `${ASSETS}/:folder/:name.json`,
  SCENE_TEXTURE: `${ASSETS}/:folder/:name.webp`,
  SPEECH: `${MISSIONS}/:id.json`,
  SOUNDS: `${SOUNDS}/index.json`,
  SOUND: `${SOUNDS}/:file`,
} as const;
