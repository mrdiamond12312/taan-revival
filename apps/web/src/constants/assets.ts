declare global {
  /** From `art.js`, which every conversion of the art writes anew. Missing where nothing is converted. */
  var ART: { version: string; scenes: string[] } | undefined;
}

const art = globalThis.ART;

/** With a version in it, the browser keeps what is below and never asks for it again. Vite has no such path. */
export const ASSETS = art && !import.meta.env.DEV ? `/art/${art.version}` : '/assets';

const scenes = art && new Set(art.scenes);

/** True as well when it is not known. */
export const hasScene = (path: string): boolean => scenes?.has(path) ?? true;
