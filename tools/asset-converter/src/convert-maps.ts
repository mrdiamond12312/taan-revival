import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { basename, join, resolve } from 'node:path';
import { deflateSync } from 'node:zlib';

import { TERRAIN } from '@taan/game';
import sharp from 'sharp';

import { decodeDds } from './dds-image';
import { readJmdArchive } from './jmd-archive';
import { parseMapScene, type TParsedMap } from './map-scene';

const OUTPUT = resolve(import.meta.dirname, '../../../apps/web/public/assets/maps');
const DEFAULT_CLIENT = resolve(import.meta.dirname, '../../../..');

const MAPS_AT_ONCE = 4;

const TERRAIN_COLORS = {
  [TERRAIN.DESTRUCTIBLE]: [255, 140, 0, 255],
  [TERRAIN.SOLID]: [0, 140, 255, 255],
};

/** Writes the collision cells, deflated, and a picture of them for people. */
const writeTerrain = async ({ scene, terrain }: TParsedMap, folder: string): Promise<void> => {
  const cells = Buffer.alloc(scene.width * scene.height);
  const pixels = Buffer.alloc(scene.width * scene.height * 4);
  for (const piece of terrain) {
    piece.cells.forEach((cell, index) => {
      if (cell !== TERRAIN.DESTRUCTIBLE && cell !== TERRAIN.SOLID) return;
      const x = piece.x + (index % piece.width);
      const y = piece.y + Math.floor(index / piece.width);
      if (x < 0 || y < 0 || x >= scene.width || y >= scene.height) return;
      cells[y * scene.width + x] = cell;
      pixels.set(TERRAIN_COLORS[cell], (y * scene.width + x) * 4);
    });
  }
  await sharp(pixels, { raw: { width: scene.width, height: scene.height, channels: 4 } })
    .png({ palette: true })
    .toFile(join(folder, 'terrain.png'));
  await writeFile(join(folder, 'terrain.bin'), deflateSync(cells));
};

const convertMap = async (archivePath: string): Promise<string | undefined> => {
  const id = basename(archivePath, '.jmd');
  const files = readJmdArchive(await readFile(archivePath), id);
  const sceneFile = files.get('map.0m');
  if (!sceneFile) return undefined;

  const parsed = parseMapScene(id, sceneFile);
  // A scene may spell a texture's name in another case than its file.
  const textures = new Map([...files].map(([path, file]) => [path.toLowerCase(), file]));
  const folder = join(OUTPUT, id);
  await mkdir(join(folder, 'textures'), { recursive: true });

  const used = new Set(parsed.scene.layers.flatMap((layer) => layer.sprites.map((s) => s.texture)));
  const missing: string[] = [];
  await Promise.all(
    [...used].map(async (texture) => {
      const dds = textures.get(`tex/${texture}.dds`.toLowerCase());
      const png = textures.get(`tex/${texture}.png`.toLowerCase());
      const target = join(folder, 'textures', `${texture}.webp`);
      if (dds) {
        const { pixels, width, height } = decodeDds(dds);
        await sharp(pixels, { raw: { width, height, channels: 4 } })
          .webp({ quality: 90 })
          .toFile(target);
      } else if (png) {
        await sharp(png).webp({ quality: 90 }).toFile(target);
      } else {
        missing.push(texture);
      }
    }),
  );

  const scene = {
    ...parsed.scene,
    layers: parsed.scene.layers.map((layer) => ({
      ...layer,
      sprites: layer.sprites.filter((sprite) => !missing.includes(sprite.texture)),
    })),
  };
  await writeTerrain(parsed, folder);
  await writeFile(join(folder, 'map.json'), JSON.stringify(scene));

  const sprites = scene.layers.reduce((total, layer) => total + layer.sprites.length, 0);
  console.log(
    `${id}: ${scene.width}x${scene.height}, ${scene.layers.length} layers, ${sprites} sprites, ` +
      `${scene.spawns.length} spawns` +
      (parsed.skippedSprites ? `, ${parsed.skippedSprites} sprites skipped` : '') +
      (missing.length ? `, missing textures: ${missing.join(', ')}` : ''),
  );
  return id;
};

const mapsFolder = join(resolve(process.argv[2] ?? DEFAULT_CLIENT), 'Data/map');
const archives = (await readdir(mapsFolder)).filter((file) => file.endsWith('.jmd')).sort();
const ids: string[] = [];
for (let start = 0; start < archives.length; start += MAPS_AT_ONCE) {
  const batch = archives.slice(start, start + MAPS_AT_ONCE);
  const converted = await Promise.all(
    batch.map((archive) => convertMap(join(mapsFolder, archive))),
  );
  ids.push(...converted.filter((id) => id !== undefined));
}
await writeFile(join(OUTPUT, 'index.json'), JSON.stringify(ids));
console.log(`${ids.length} maps written to ${OUTPUT}`);
