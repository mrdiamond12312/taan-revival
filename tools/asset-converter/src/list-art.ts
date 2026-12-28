import { createHash } from 'node:crypto';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';

const FOLDER = resolve(import.meta.dirname, '../../../apps/web/public/assets');
const NAME = 'art.js';
/** Folders with animations, of which many are optional. */
const WITH_SCENES = /^(weapons|effects|items)\/.+\/.+\.json$/;

const entries = await readdir(FOLDER, { recursive: true, withFileTypes: true });
const files = entries
  .filter((entry) => entry.isFile() && entry.name !== NAME)
  .map((entry) => join(entry.parentPath, entry.name).slice(FOLDER.length + 1))
  .map((path) => path.replaceAll('\\', '/'))
  .sort();

const hash = createHash('sha256');
for (const file of files) hash.update(file).update(await readFile(join(FOLDER, file)));
const version = hash.digest('hex').slice(0, 12);
const scenes = files.filter((file) => WITH_SCENES.test(file)).map((file) => file.slice(0, -5));

// Read by apps/web/src/constants/assets.ts, before anything of the client runs.
await writeFile(join(FOLDER, NAME), `globalThis.ART=${JSON.stringify({ version, scenes })};`);
console.log(`Version ${version} of ${files.length} files, ${scenes.length} of them animations`);
