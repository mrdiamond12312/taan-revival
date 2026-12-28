import { type Application, Assets } from 'pixi.js';
import { useCallback, useEffect } from 'react';

import type { TMapStageProps } from '@/components/MapStage';
import { createOverlays } from '@/components/MapStage/helpers/createOverlays';
import { createMapView } from '@/game/createMapView';
import { usePixiStage } from '@/game/usePixiStage';

const KEY_STEP = 60;
const KEY_DIRECTIONS: Partial<Record<string, [number, number]>> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

export const useMapStage = ({
  scene,
  isTerrainShown = false,
  areSpawnsShown = false,
}: TMapStageProps) => {
  const create = useCallback(
    async (app: Application) => {
      const map = await createMapView(scene);
      const { url, setOverlays } = await createOverlays(scene, map.world);
      let camera = { x: scene.width / 2, y: scene.height / 2 };
      const moveBy = (x: number, y: number) => {
        const scale = map.root.scale.x;
        camera = map.moveCamera({ x: camera.x + x / scale, y: camera.y + y / scale }, app.screen);
      };
      moveBy(0, 0);
      app.renderer.on('resize', () => {
        moveBy(0, 0);
      });
      app.ticker.add(({ elapsedMS }) => {
        map.update(elapsedMS);
      });
      return {
        root: map.root,
        moveBy,
        setOverlays,
        destroy: () => void Assets.unload([...map.urls, url]),
      };
    },
    [scene],
  );
  const { containerRef, stage, error } = usePixiStage(create);

  useEffect(() => {
    stage?.setOverlays(isTerrainShown, areSpawnsShown);
  }, [stage, isTerrainShown, areSpawnsShown]);

  return {
    containerRef,
    error,
    onPointerDown: (event: React.PointerEvent) => {
      event.currentTarget.setPointerCapture(event.pointerId);
    },
    onPointerMove: (event: React.PointerEvent) => {
      if (event.buttons === 1) stage?.moveBy(-event.movementX, -event.movementY);
    },
    onKeyDown: (event: React.KeyboardEvent) => {
      const direction = KEY_DIRECTIONS[event.key];
      if (!direction) return;
      event.preventDefault();
      stage?.moveBy(direction[0] * KEY_STEP, direction[1] * KEY_STEP);
    },
  };
};
