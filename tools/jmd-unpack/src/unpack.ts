import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve, sep } from 'node:path';

import { readDataTable } from './data-table';
import { readJmdArchive } from './jmd-archive';

/*
 * Unpacks the client whose folder it is given into `unpacked`, as plain files: `Data/map/a.jmd`
 * becomes the folder `Data/map/a` and `Data/map/a.list`, the paths in it in the archive's order.
 */

const OUTPUT = resolve(import.meta.dirname, '../unpacked');
/** Says which client was unpacked. Written last, so that an interrupted run starts over. */
const DONE = join(OUTPUT, 'client.txt');

const write = (path: string, contents: Buffer | string): void => {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, contents);
};

const isUnpacked = (client: string): boolean => {
  try {
    return readFileSync(DONE, 'utf8') === client;
  } catch {
    return false;
  }
};

const unpack = (client: string): void => {
  const paths = readdirSync(join(client, 'Data'), { recursive: true, encoding: 'utf8' });
  const archives = paths.filter((path) => path.endsWith('.jmd'));
  const tables = readdirSync(join(client, 'DataSub')).filter((name) => /^data\d+\.0m$/.test(name));
  console.log('Unpacking the client. This takes a few minutes, but only the first time.');
  rmSync(OUTPUT, { recursive: true, force: true });

  for (const path of archives) {
    const files = readJmdArchive(readFileSync(join(client, 'Data', path)), basename(path, '.jmd'));
    const folder = join(OUTPUT, 'Data', path.slice(0, -'.jmd'.length));
    for (const [name, contents] of files) {
      const target = resolve(folder, name);
      if (!target.startsWith(folder + sep)) throw new Error(`${path} writes outside its folder`);
      write(target, contents);
    }
    write(`${folder}.list`, [...files.keys()].join('\n'));
  }
  for (const name of tables) {
    write(
      join(OUTPUT, 'DataSub', name),
      readDataTable(readFileSync(join(client, 'DataSub', name))),
    );
  }
  write(DONE, client);
  console.log(`${archives.length} archives and ${tables.length} tables unpacked to ${OUTPUT}`);
};

const [folder] = process.argv.slice(2);
if (!folder) throw new Error("Name the client's folder");
const client = resolve(folder);
// shortcut: a client changed in place is not noticed, delete `unpacked` then.
if (!isUnpacked(client)) unpack(client);
