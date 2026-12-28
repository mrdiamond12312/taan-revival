import type { TMapScene } from '@taan/game';
import { Assets, Container, type Texture } from 'pixi.js';

import { clampCamera, getLayerPosition, getScreen, type TPoint } from '@/game/camera';
import { createSprites } from '@/game/createSprites';
import { getTextureUrl } from '@/services/maps/api-services';

export type TMapView = {
  root: Container;
  /** The layer the terrain belongs to. */
  ground: Container | undefined;
  /** Empty, around the middle of the screen, right behind the ground. */
  backdrop: Container;
  /** Empty, around the middle of the screen, in front of everything. */
  overlay: Container;
  /** Empty, in map pixels, between the ground and the layers in front of the characters. */
  world: Container;
  /** Returns the camera's top left corner after keeping it inside the map. */
  moveCamera: (camera: TPoint, canvas: { width: number; height: number }, zoom?: number) => TPoint;
  update: (elapsed: number) => void;
  /** To unload once the view is gone. */
  urls: string[];
};

export const createMapView = async (scene: TMapScene): Promise<TMapView> => {
  const urls = [
    ...new Set(
      scene.layers.flatMap((layer) =>
        layer.sprites.map((sprite) => getTextureUrl(scene.id, sprite.texture)),
      ),
    ),
  ];
  const textures = await Assets.load<Texture>(urls);

  const root = new Container();
  const animations: ((time: number) => void)[] = [];
  const layers = scene.layers.map((layer) => {
    const { root: container, setTime } = createSprites(
      layer.sprites,
      (name) => textures[getTextureUrl(scene.id, name)],
    );
    animations.push(setTime);
    root.addChild(container);
    return { container, depth: layer.depth, width: layer.width, height: layer.height };
  });
  // The nearest one behind the characters: a backdrop or a foreground may have the map's size too.
  const ground = layers.findLast(
    ({ depth, width, height }) => depth > 0 && width === scene.width && height === scene.height,
  )?.container;

  const world = new Container();
  root.addChildAt(world, layers.filter(({ depth }) => depth > 0).length);
  const backdrop = new Container();
  root.addChildAt(backdrop, root.getChildIndex(ground ?? world));
  const overlay = new Container();
  root.addChild(overlay);
  layers.push({ container: world, depth: 0, width: scene.width, height: scene.height });

  let time = 0;
  return {
    root,
    ground,
    backdrop,
    overlay,
    world,
    moveCamera: (camera, canvas, zoom = 1) => {
      const screen = getScreen(canvas, zoom);
      const clamped = clampCamera(camera, scene, screen);
      root.scale.set(screen.scale);
      backdrop.position.set(screen.width / 2, screen.height / 2);
      overlay.position.copyFrom(backdrop.position);
      overlay.scale.set(1 / zoom);
      for (const layer of layers) {
        const { x, y } = getLayerPosition(clamped, layer, scene, screen);
        layer.container.position.set(x, y);
      }
      return clamped;
    },
    update: (elapsed) => {
      time += elapsed;
      for (const setTime of animations) setTime(time);
    },
    urls,
  };
};
