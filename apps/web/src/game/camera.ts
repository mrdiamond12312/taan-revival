type TSize = { width: number; height: number };
export type TPoint = { x: number; y: number };

/** Keeps the screen inside the map, or centres a map smaller than the screen. */
export const clampCamera = (camera: TPoint, map: TSize, screen: TSize): TPoint => {
  const clampAxis = (value: number, mapSize: number, screenSize: number) =>
    mapSize <= screenSize
      ? (mapSize - screenSize) / 2
      : Math.min(Math.max(value, 0), mapSize - screenSize);
  return {
    x: clampAxis(camera.x, map.width, screen.width),
    y: clampAxis(camera.y, map.height, screen.height),
  };
};

/** Layers scroll by their own size, so all of them reach their edges together with the map. */
export const getLayerPosition = (
  camera: TPoint,
  layer: TSize,
  map: TSize,
  screen: TSize,
): TPoint => {
  const moveAxis = (value: number, layerSize: number, mapSize: number, screenSize: number) =>
    mapSize <= screenSize
      ? (screenSize - layerSize) / 2
      : (-value * (layerSize - screenSize)) / (mapSize - screenSize);
  return {
    x: moveAxis(camera.x, layer.width, map.width, screen.width),
    y: moveAxis(camera.y, layer.height, map.height, screen.height),
  };
};

/** The original client draws the world for a screen this large; other screens are scaled to it. */
const ORIGINAL_SCREEN = { width: 1024, height: 768 };

/** How much of the world a canvas shows. Never more than the original, or backgrounds end early. */
export const getScreen = (canvas: TSize, zoom = 1) => {
  const fit = Math.max(
    canvas.width / ORIGINAL_SCREEN.width,
    canvas.height / ORIGINAL_SCREEN.height,
  );
  const scale = fit * zoom;
  return { scale, width: canvas.width / scale, height: canvas.height / scale };
};

/** How far behind it is, in milliseconds. Measured in the original. */
export const FOLLOW_TIMES = { missile: 125, player: 180 };

/** Moves part of the way to the target, the same distance per second at any frame rate. */
export const followCamera = (
  camera: TPoint,
  target: TPoint,
  elapsed: number,
  followTime = FOLLOW_TIMES.player,
): TPoint => {
  const share = 1 - Math.exp(-elapsed / followTime);
  return {
    x: camera.x + (target.x - camera.x) * share,
    y: camera.y + (target.y - camera.y) * share,
  };
};
