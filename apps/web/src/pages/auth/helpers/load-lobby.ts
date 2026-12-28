import { loadArt } from '@/helpers/load-art';

/** Fetches what comes after the login. What fails is fetched again by the page that needs it. */
export const loadLobby = async (onProgress: (share: number) => void): Promise<void> => {
  await Promise.allSettled([
    import('@/pages/lobby'),
    import('@/pages/room'),
    import('@/pages/shop'),
    loadArt(onProgress),
  ]);
};
