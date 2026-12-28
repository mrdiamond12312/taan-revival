import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

import { Injectable } from '@nestjs/common';
import type { TBingoCatalog, TDye, TEquipment, TOutfit } from '@taan/game';

import { ApiConfigService } from '@/shared/services/api-config.service';

/** The original's tables of items. They have what is not for sale too, without a price. */
@Injectable()
export class CatalogService {
  private readonly files = new Map<string, Promise<unknown>>();

  constructor(private readonly config: ApiConfigService) {}

  list(): Promise<TOutfit[]> {
    return this.read(this.config.outfitsFile) as Promise<TOutfit[]>;
  }

  getEquipment(): Promise<TEquipment> {
    return this.read(this.beside('equipment.json')) as Promise<TEquipment>;
  }

  getBingo(): Promise<TBingoCatalog> {
    return this.read(this.beside('bingo.json')) as Promise<TBingoCatalog>;
  }

  getDyes(): Promise<TDye[]> {
    return this.read(this.beside('dyes.json')) as Promise<TDye[]>;
  }

  private beside(name: string): string {
    return join(dirname(this.config.outfitsFile), name);
  }

  /** Once: they only change when the assets are converted again. */
  private read(path: string): Promise<unknown> {
    const known = this.files.get(path);
    if (known) return known;
    const file = readFile(path, 'utf8').then((text): unknown => JSON.parse(text));
    this.files.set(path, file);
    // Not converted yet: tried again the next time.
    file.catch(() => this.files.delete(path));
    return file;
  }
}
