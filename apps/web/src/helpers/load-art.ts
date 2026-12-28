import { ASSETS } from '@/constants/assets';
import { getUiUrl } from '@/constants/ui-art';

/** Kept, so that the browser does not forget them between two screens. */
const pictures = new Map<string, Promise<HTMLImageElement>>();

const loadPicture = (name: string): Promise<HTMLImageElement> => {
  const known = pictures.get(name);
  if (known) return known;
  const picture = new Image();
  picture.src = getUiUrl(name);
  const loading = picture.decode().then(() => picture);
  // One that failed is asked for again by the next screen.
  loading.catch(() => pictures.delete(name));
  pictures.set(name, loading);
  return loading;
};

/** What a screen has to have before it is shown. Never fails: a screen without art still works. */
export const loadScreen = async (art?: string): Promise<void> => {
  await Promise.allSettled([
    document.fonts.load('16px TAAN'),
    ...['leather', 'leather-corner', art].filter((name) => name !== undefined).map(loadPicture),
  ]);
};

const loadNames = async (): Promise<string[]> => {
  const response = await fetch(`${ASSETS}/ui/index.json`);
  return response.ok ? ((await response.json()) as string[]) : [];
};

let loadingAll: Promise<void> | undefined;
const listeners = new Set<(share: number) => void>();

const loadAll = async (): Promise<void> => {
  // Without the list, each screen fetches its own.
  const names = await loadNames().catch(() => []);
  let done = 0;
  await Promise.allSettled(
    names.map((name) =>
      loadPicture(name).finally(() => {
        done++;
        listeners.forEach((listener) => {
          listener(done / names.length);
        });
      }),
    ),
  );
};

/** Every picture of the screens, once: some 5 MB together. */
export const loadArt = async (onProgress?: (share: number) => void): Promise<void> => {
  if (onProgress) listeners.add(onProgress);
  loadingAll ??= loadAll();
  await loadingAll;
  if (onProgress) listeners.delete(onProgress);
};
