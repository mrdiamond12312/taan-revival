const CHARACTERS = '/assets/characters';
const OUTFITS = '/assets/outfits';
const BINGO = '/assets/bingo';
const WEAPONS = '/assets/weapons';
const ITEMS = '/assets/items';
const MISSIONS = '/assets/missions';
const SOUNDS = '/assets/sounds';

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
  SCENE: '/assets/:folder/:name.json',
  SCENE_TEXTURE: '/assets/:folder/:name.webp',
  SPEECH: `${MISSIONS}/:id.json`,
  SOUNDS: `${SOUNDS}/index.json`,
  SOUND: `${SOUNDS}/:file`,
} as const;
