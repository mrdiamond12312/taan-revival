import { afterEach, expect, it, vi } from 'vitest';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.resetModules();
});

it('asks for the art by its version, and only for animations there are', async () => {
  vi.stubGlobal('ART', { version: 'v1', scenes: ['weapons/cannon/shot/missile'] });
  vi.stubEnv('DEV', false);
  const load = vi.fn(() => Promise.resolve(Response.json([])));
  vi.stubGlobal('fetch', load);
  const { getScene, getItemUrl } = await import('@/services/art/api-services');
  expect(getItemUrl('plus1')).toBe('/art/v1/items/plus1.webp');
  await getScene('weapons/cannon/shot', 'missile');
  await expect(getScene('weapons/cannon/shot', 'missile-special')).rejects.toThrow();
  expect(load.mock.calls).toEqual([['/art/v1/weapons/cannon/shot/missile.json']]);
});

it('still finds the art without a version', async () => {
  vi.stubGlobal('ART', undefined);
  const { getItemUrl } = await import('@/services/art/api-services');
  const { hasScene } = await import('@/constants/assets');
  expect(getItemUrl('plus1')).toBe('/assets/items/plus1.webp');
  expect(hasScene('weapons/cannon/shot/missile')).toBe(true);
});
