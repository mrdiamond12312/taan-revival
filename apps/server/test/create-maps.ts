import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { deflateSync } from 'node:zlib';

import { TERRAIN, TMapScene } from '@taan/game';

const [width, height, ground] = [2000, 1000, 600];
/** Those the tests name, the missions' among them, and enough to draw from. */
const IDS = [
  'jungle',
  'maple',
  'horrorbeach',
  'flat1',
  'flat2',
  'flat3',
  'flat4',
  'flat5',
  'flat6',
];

/** Flat maps to play on, as the converted ones are not in Git. */
export default async function createMaps(): Promise<() => Promise<void>> {
  const folder = await mkdtemp(join(tmpdir(), 'taan-maps-'));
  const cells = new Uint8Array(width * height).fill(TERRAIN.DESTRUCTIBLE, width * ground);
  const terrain = deflateSync(cells);
  const spawns = Array.from({ length: 8 }, (_, index) => ({
    x: 200 + index * 220,
    y: ground,
    team: 0,
  }));
  for (const id of IDS) {
    const scene: TMapScene = { id, width, height, layers: [], spawns };
    await mkdir(join(folder, id));
    await writeFile(join(folder, id, 'map.json'), JSON.stringify(scene));
    await writeFile(join(folder, id, 'terrain.bin'), terrain);
  }
  await writeFile(join(folder, 'index.json'), JSON.stringify(IDS));
  process.env.MAPS_FOLDER = folder;
  return () => rm(folder, { recursive: true });
}
