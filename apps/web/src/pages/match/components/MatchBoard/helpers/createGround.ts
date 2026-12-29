import { findSlope, type TCrater, type TTerrain } from '@taan/game';
import {
  CanvasSource,
  Container,
  Rectangle,
  type Renderer,
  RenderTexture,
  Sprite,
  Texture,
} from 'pixi.js';

import type { TPoint } from '@/game/camera';
import { digMask, type THoleArt } from '@/pages/match/components/MatchBoard/helpers/dig-mask';

/** 30 %, measured on the minimap of the original. */
const MINIMAP_TINT = 0x4d4d4d;

const getKey = (crater: TCrater) => JSON.stringify(crater);

const createPicture = (width: number, height: number, colors: Uint8ClampedArray) => {
  const pixels = new ImageData(width, height);
  pixels.data.set(colors);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  canvas.getContext('2d')?.putImageData(pixels, 0, 0);
  return new Sprite(new Texture({ source: new CanvasSource({ resource: canvas }) }));
};

/** Replaces a layer's sprites with one picture of them that craters can be cut out of. */
export const createGround = (
  renderer: Renderer,
  layer: Container,
  terrain: TTerrain,
  holes: Map<string, THoleArt | undefined>,
) => {
  const art = new Container();
  art.addChild(...layer.removeChildren());
  const { width, height } = terrain;
  const picture = RenderTexture.create({ width, height });
  layer.addChild(new Sprite(picture));

  let current = terrain;
  let version = 0;
  const cut = new Set<string>();
  const reset = () => {
    current = { ...terrain, cells: terrain.cells.slice() };
    version++;
    cut.clear();
    renderer.render({ container: art, target: picture, clear: true });
  };
  reset();

  const dig = (crater: TCrater) => {
    if (cut.has(getKey(crater))) return;
    cut.add(getKey(crater));
    version++;
    const mask = digMask(current, crater, holes.get(crater.art), terrain);
    if (!mask) return;

    const erased = new Uint8ClampedArray(mask.rim.length);
    mask.isErased.forEach((isErased, index) => {
      if (isErased) erased[index * 4 + 3] = 255;
    });
    const eraser = createPicture(mask.width, mask.height, erased);
    eraser.blendMode = 'erase';
    const rim = createPicture(mask.width, mask.height, mask.rim);
    const container = new Container();
    container.addChild(eraser, rim);
    container.position.set(mask.left, mask.top);
    // The position of what is rendered counts only inside a parent.
    const root = new Container();
    root.addChild(container);
    renderer.render({ container: root, target: picture, clear: false });
    root.destroy({ children: true, texture: true, textureSource: true });
  };

  return {
    dig,
    /** With the holes that show by now. */
    getTerrain: () => current,
    /** How someone who stands there leans, with the holes that show by now. */
    getSlope: ({ x, y }: TPoint) => findSlope(current, { x: Math.round(x), y: Math.round(y) }),
    /** Makes the ground show exactly these craters. */
    setCraters: (craters: TCrater[]) => {
      const wanted = new Set(craters.map(getKey));
      if ([...cut].some((key) => !wanted.has(key))) reset();
      craters.forEach(dig);
    },
    /** Another one after each change. */
    getVersion: () => version,
    /** Fills the canvas with all of it, for the minimap. */
    drawSmall: (canvas: HTMLCanvasElement) => {
      const { width, height } = canvas;
      const small = new Sprite(picture);
      small.setSize(width, height);
      small.tint = MINIMAP_TINT;
      // The size of what is rendered counts only inside a parent, too.
      const root = new Container();
      root.addChild(small);
      const frame = new Rectangle(0, 0, width, height);
      const drawn = renderer.extract.canvas({ target: root, frame, resolution: 1 });
      root.destroy({ children: true });
      const context = canvas.getContext('2d');
      context?.clearRect(0, 0, width, height);
      context?.drawImage(drawn as HTMLCanvasElement, 0, 0);
    },
    destroy: () => {
      picture.destroy(true);
      art.destroy({ children: true });
    },
  };
};
