import type { TMapScene } from '@taan/game';
import { Assets, type Container, Graphics, Sprite, type Texture } from 'pixi.js';

import { TEAMS } from '@/constants/team';
import { getTerrainUrl } from '@/services/maps/api-services';

const SPAWN_RADIUS = 14;
const SPAWN_COLORS = ['#ffffff', TEAMS[1].color, TEAMS[2].color];

export const createOverlays = async (scene: TMapScene, world: Container) => {
  const url = getTerrainUrl(scene.id);
  const terrain = new Sprite(await Assets.load<Texture>(url));
  terrain.alpha = 0.6;

  const spawns = new Graphics();
  for (const { x, y, team } of scene.spawns) {
    spawns
      .circle(x, y, SPAWN_RADIUS)
      .fill(SPAWN_COLORS[team] ?? '#ffffff')
      .stroke({ width: 3, color: 0x000000 });
  }
  world.addChild(terrain, spawns);

  return {
    url,
    setOverlays: (isTerrainShown: boolean, areSpawnsShown: boolean) => {
      terrain.visible = isTerrainShown;
      spawns.visible = areSpawnsShown;
    },
  };
};
