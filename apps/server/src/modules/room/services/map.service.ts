import { randomInt } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { inflate } from 'node:zlib';

import { Injectable } from '@nestjs/common';
import { WsException } from '@nestjs/websockets';
import { MISSIONS, RANDOM_MAP, type TMapScene, type TMode, type TTerrain } from '@taan/game';

import { ApiConfigService } from '@/shared/services/api-config.service';

const MIN_SPAWNS = 2;
/** Never drawn: they have too few places for a full room. */
const MISSION_MAPS = new Set(Object.values(MISSIONS).map((mission) => mission?.mapId));

@Injectable()
export class MapService {
  constructor(private readonly config: ApiConfigService) {}

  /** The scene a room's map or mission is played on, drawn anew for `RANDOM_MAP`. `chosenId` may be anything a client sent. */
  async getPlayable(chosenId: string, mode: TMode): Promise<TMapScene> {
    const isMission = Object.hasOwn(MISSIONS, chosenId);
    if (isMission !== (mode === 'mission')) throw new WsException('Not for this mode');
    const mapIds = JSON.parse(await this.read('index.json')) as string[];
    const drawable = mapIds.filter((id) => !MISSION_MAPS.has(id));
    const mapId =
      chosenId === RANDOM_MAP
        ? (drawable[randomInt(drawable.length)] ?? '')
        : (MISSIONS[chosenId]?.mapId ?? chosenId);
    // Only a listed id ever becomes part of a path.
    if (!mapIds.includes(mapId)) throw new WsException('This map does not exist');

    const scene = JSON.parse(await this.read(mapId, 'map.json')) as TMapScene;
    if (scene.spawns.length < MIN_SPAWNS) throw new WsException('This map cannot be played');
    return scene;
  }

  async getTerrain({ id, width, height }: TMapScene): Promise<TTerrain> {
    const cells = await promisify(inflate)(
      await readFile(join(this.config.mapsFolder, id, 'terrain.bin')),
    );
    if (cells.length !== width * height) throw new Error(`The terrain of ${id} has the wrong size`);
    return { width, height, cells };
  }

  private read(...path: string[]): Promise<string> {
    return readFile(join(this.config.mapsFolder, ...path), 'utf8');
  }
}
