import { execFileSync } from 'node:child_process';
import { readdir, readFile } from 'node:fs/promises';
import { basename, dirname, join, resolve } from 'node:path';

/*
 * The original client's files. `tools/jmd-unpack` is a program of its own, under another licence:
 * start it and read what it wrote, but never import from it.
 */

const UNPACKER = resolve(import.meta.dirname, '../../jmd-unpack');
const DEFAULT_CLIENT = resolve(import.meta.dirname, '../../../..');

// shortcut: the first run unpacks, so let it finish before running several side by side.
execFileSync(
  process.execPath,
  ['--import', 'tsx', 'src/unpack.ts', resolve(process.argv[2] ?? DEFAULT_CLIENT)],
  { cwd: UNPACKER, stdio: 'inherit' },
);

/** Holds a folder and a `.list` for each archive. */
export const DATA = join(UNPACKER, 'unpacked/Data');

export type TFiles = ReadonlyMap<string, Buffer>;

/** Every file of an archive, by its path in it. The tables do not care for capitals. */
export const readArchive = async (path: string): Promise<TFiles> => {
  const wanted = `${basename(path)}.list`.toLowerCase();
  const parent = join(DATA, dirname(path));
  const list = (await readdir(parent)).find((name) => name.toLowerCase() === wanted);
  if (!list) throw new Error(`There is no ${path}`);
  const names = (await readFile(join(parent, list), 'utf8')).split('\n').filter(Boolean);
  const folder = join(parent, basename(list, '.list'));
  return new Map(
    await Promise.all(
      names.map(async (name) => [name, await readFile(join(folder, name))] as const),
    ),
  );
};

/** The records of a table, such as `data00.0m`. */
export const readTable = (name: string): Promise<Buffer> =>
  readFile(join(UNPACKER, 'unpacked/DataSub', name));
