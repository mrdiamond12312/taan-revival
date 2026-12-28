// Vitest loads itself twice, and finds no tests, when the working folder's drive letter is
// lower case, as it is in VS Code's terminal on Windows. So run it from the real path.
import { spawnSync } from 'node:child_process';
import { realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const vitest = realpathSync.native(
  fileURLToPath(new URL('../node_modules/vitest/vitest.mjs', import.meta.url)),
);
const { status } = spawnSync(process.execPath, [vitest, 'run', ...process.argv.slice(2)], {
  cwd: realpathSync.native(process.cwd()),
  stdio: 'inherit',
});
process.exit(status ?? 1);
