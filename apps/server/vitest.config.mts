import { fileURLToPath } from 'node:url';

import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';

process.loadEnvFile(fileURLToPath(new URL('./.env', import.meta.url)));
const databaseUrl = new URL(process.env.DATABASE_URL ?? '');
databaseUrl.pathname = '/taan_test';

export default defineConfig({
  // SWC emits the constructor types Nest injects by, which Vitest's own compiler does not.
  plugins: [swc.vite({ module: { type: 'es6' } })],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  test: {
    include: ['test/**/*.e2e-spec.ts', 'src/**/*.spec.ts'],
    globalSetup: ['./test/create-database.ts', './test/create-maps.ts'],
    env: { DATABASE_URL: databaseUrl.href, ALLOWED_ORIGINS: 'http://localhost:3000' },
    // They share one database.
    fileParallelism: false,
  },
});
