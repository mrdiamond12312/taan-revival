import { ASSETS } from '@/constants/assets';

const MAPS = `${ASSETS}/maps`;

export const API_ENDPOINTS = {
  MAPS: `${MAPS}/index.json`,
  MAP: `${MAPS}/:mapId/map.json`,
  TERRAIN: `${MAPS}/:mapId/terrain.png`,
  TERRAIN_CELLS: `${MAPS}/:mapId/terrain.bin`,
  TEXTURE: `${MAPS}/:mapId/textures/:texture.webp`,
} as const;
