import type { TMapScene, TTerrain } from '@taan/game';
import urlcat from 'urlcat';

import { API_ENDPOINTS } from '@/services/maps/api-path';
import { request } from '@/services/request';

export const getMapIds = () => request<string[]>(API_ENDPOINTS.MAPS);

export const getMapScene = (mapId: string) =>
  request<TMapScene>(urlcat(API_ENDPOINTS.MAP, { mapId }));

export const getTerrainUrl = (mapId: string) => urlcat(API_ENDPOINTS.TERRAIN, { mapId });

export const getTextureUrl = (mapId: string, texture: string) =>
  urlcat(API_ENDPOINTS.TEXTURE, { mapId, texture });

export const getTerrain = async ({ id, width, height }: TMapScene): Promise<TTerrain> => {
  const response = await fetch(urlcat(API_ENDPOINTS.TERRAIN_CELLS, { mapId: id }));
  if (!response.ok || !response.body) throw new Error(`Could not load the terrain of ${id}`);
  const inflated = response.body.pipeThrough(new DecompressionStream('deflate'));
  const cells = new Uint8Array(await new Response(inflated).arrayBuffer());
  if (cells.length !== width * height) throw new Error(`The terrain of ${id} has the wrong size`);
  return { width, height, cells };
};
