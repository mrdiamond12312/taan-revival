import { expect, it } from 'vitest';

import {
  collectCharacter,
  collectQuads,
  getMoves,
  PART,
  type TOutfitPart,
  type TSceneNode,
} from '../src';

const track = (duration: number) => ({
  keys: [{ time: 0, values: [1] }],
  once: false,
  duration,
  pivot: [0, 0] as [number, number],
});
const node: TSceneNode = {
  texture: 'coat',
  additive: false,
  rect: [0, 0, 32, 64],
  uv: [0, 0, 0.25, 0.5],
  depth: 0,
  transform: [1, 0, 0, 1, 0, 0],
  children: [],
};

it('cuts a picture by its frames, or by its own cut when the only frame is all of it', () => {
  const strip = { ...track(100), columns: 4, width: 0.25, height: 0.5 };
  const whole = { ...track(100), columns: 1, width: 1, height: 1 };
  expect(collectQuads({ ...node, frames: strip }, 0)[0]?.uv).toEqual([0.25, 0, 0.5, 0.5]);
  expect(collectQuads({ ...node, frames: whole }, 0)[0]?.uv).toEqual(node.uv);
});

it('finds the moves of an outfit, each as long as its longest part', () => {
  const place = (duration: number) => ({
    slot: 0,
    bone: 0,
    node: { ...node, children: [{ ...node, alpha: track(duration) }] },
  });
  const clothes: TOutfitPart = {
    type: PART.clothes,
    poses: { 0: [place(50)], 1: [place(2000)], 3: [place(500), place(4000)] },
  };
  const moves = getMoves([{ type: PART.hat, poses: { 2: [place(100)] } }, clothes]);
  expect(moves.map(({ pose, frameDuration }) => [pose, frameDuration])).toEqual([
    [1, 2000],
    [3, 4000],
  ]);
});

it('moves the head with the neck, only in the pose the clothes move it in', () => {
  const still = { x: 0, y: -44 };
  const bones = [[], [still, still]];
  const head: TOutfitPart = { type: PART.head, poses: { 0: [{ slot: 5, bone: 1, node }] } };
  const move = { ...track(100), keys: [{ time: 0, values: [0, 7] }] };
  const clothes: TOutfitPart = {
    type: PART.clothes,
    poses: {},
    sways: [{ bone: 1, pose: 1, x: 0, y: -5, move }],
  };
  const getHeight = (pose: number) =>
    collectCharacter([head, clothes], bones, { pose, face: 15 }, 0)[0]?.matrix[5];
  expect([getHeight(0), getHeight(1)]).toEqual([-44, -42]);
});

it('draws hair without a depth of its own around the head, not over it', () => {
  const bones = [[], [{ x: 0, y: 0 }]];
  const place = (slot: number, texture: string, depth: number) => ({
    slot,
    bone: 1,
    node: { ...node, texture, depth },
  });
  const head: TOutfitPart = { type: PART.head, poses: { 0: [place(5, 'head', 195)] } };
  const hair: TOutfitPart = {
    type: PART.hair,
    poses: { 0: [place(7, 'front', 0), place(8, 'back', 0)] },
  };
  const quads = collectCharacter([head, hair], bones, { pose: 0, face: 15 }, 0);
  expect(quads.map(({ texture }) => texture)).toEqual(['back', 'head', 'front']);
});

it('lets the face go on and keeps what is on the back while the clothes make a move', () => {
  const still = { x: 0, y: 0 };
  const bones = [[still, still, still, still, still]];
  const place = (texture: string) => {
    const move = { ...track(0), keys: [0, 9000].map((time) => ({ time, values: [time, 0] })) };
    return [{ slot: 0, bone: 0, node: { ...node, texture, move } }];
  };
  const parts: TOutfitPart[] = [
    { type: PART.clothes, poses: { 0: place('coat'), 1: place('jog') } },
    { type: PART.eye, poses: { 15: place('eyes') } },
    { type: PART.back, poses: { 0: place('balloons'), 4: [] } },
  ];
  const collect = (pose: number) =>
    collectCharacter(parts, bones, { pose, face: 15 }, 100, 7000).map(({ texture, matrix }) => [
      texture,
      Math.abs(matrix[4]),
    ]);
  expect(collect(1)).toEqual([
    ['jog', 100],
    ['eyes', 7000],
    ['balloons', 7000],
  ]);
  expect(collect(4).map(([texture]) => texture)).not.toContain('balloons');
});
